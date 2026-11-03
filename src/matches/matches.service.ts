import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMatchDto } from './dto/create-match.dto';
import { SubmitMatchResultDto, PlayerResultDto } from './dto/submit-match-result.dto';
import { RecordCompletedMatchDto } from './dto/record-completed-match.dto';

@Injectable()
export class MatchesService {
  private readonly logger = new Logger('MatchesService');

  constructor(private readonly prisma: PrismaService) {}

  // =========================================================================
  // 1. POST /api/matches - Tạo bản ghi trận đấu (Create Match Record)
  // =========================================================================
  async createMatch(dto: CreateMatchDto) {
    this.logger.log(
      `[MATCH-CREATE] 🎮 Bắt đầu khởi tạo trận đấu mới (Mode: ${dto.gameMode || 'battle_royale'}, Map: ${dto.mapId || 'Mặc định'}, Players: ${dto.players?.length || 0})`,
    );

    if (!dto.players || dto.players.length === 0) {
      throw new BadRequestException('Trận đấu phải có ít nhất 1 người chơi');
    }

    // Kiểm tra trùng lặp người chơi trong danh sách tạo trận
    const playerUserIds = dto.players.map((p) => p.userId);
    const uniqueUserIds = new Set(playerUserIds);
    if (uniqueUserIds.size !== playerUserIds.length) {
      throw new BadRequestException('Danh sách người chơi trong trận đấu bị trùng lặp');
    }

    // Kiểm tra tất cả người chơi có tồn tại trong hệ thống không
    for (const p of dto.players) {
      const user = await this.prisma.users.findUnique({
        where: { id: p.userId },
      });
      if (!user) {
        this.logger.warn(`[MATCH-CREATE] ❌ User ID không tồn tại: ${p.userId}`);
        throw new NotFoundException(`Người chơi với ID "${p.userId}" không tồn tại trong hệ thống`);
      }
    }

    // Kiểm tra tính hợp lệ của game_servers nếu có truyền
    if (dto.serverId) {
      const server = await this.prisma.game_servers.findUnique({
        where: { id: dto.serverId },
      });
      if (!server) {
        this.logger.warn(`[MATCH-CREATE] ❌ Server ID không tồn tại: ${dto.serverId}`);
        throw new NotFoundException('Game Server không tồn tại');
      }
    }

    // Kiểm tra map nếu có truyền
    if (dto.mapId) {
      const map = await this.prisma.maps.findUnique({
        where: { id: dto.mapId },
      });
      if (!map) {
        this.logger.warn(`[MATCH-CREATE] ❌ Map ID không tồn tại: ${dto.mapId}`);
        throw new NotFoundException('Bản đồ (Map) không tồn tại');
      }
    }

    // Thực hiện tạo match và các match_players trong Transaction
    const match = await this.prisma.$transaction(async (tx) => {
      const newMatch = await tx.matches.create({
        data: {
          server_id: dto.serverId,
          map_id: dto.mapId,
          game_mode: dto.gameMode || 'battle_royale',
          status: 'playing',
          start_time: new Date(),
        },
      });

      // Tạo người chơi tham gia trận đấu
      for (const p of dto.players) {
        await tx.match_players.create({
          data: {
            match_id: newMatch.id,
            user_id: p.userId,
            team: p.team || 'red',
            score: 0,
            reward_coins: 0,
          },
        });
      }

      return newMatch;
    });

    this.logger.log(`[MATCH-CREATE] ✅ Khởi tạo trận đấu thành công với ID: ${match.id}`);

    return this.getMatchDetail(match.id);
  }

  // =========================================================================
  // 2. POST /api/matches/{matchId}/result - Nộp kết quả trận đấu (Submit Match Result)
  // Bao gồm 2 Internal Services:
  // - Save Match Player Result (Ghi nhận kết quả người chơi)
  // - Calculate Match Reward (Tính thưởng và cộng ví tiền)
  // =========================================================================
  async submitMatchResult(matchId: string, dto: SubmitMatchResultDto) {
    this.logger.log(
      `[MATCH-RESULT] 🏆 Nộp kết quả trận đấu ID: ${matchId} (${dto.playerResults?.length || 0} người chơi)`,
    );

    const existingMatch = await this.prisma.matches.findUnique({
      where: { id: matchId },
      include: {
        match_players: true,
      },
    });

    if (!existingMatch) {
      this.logger.warn(`[MATCH-RESULT] ❌ Trận đấu không tồn tại: ${matchId}`);
      throw new NotFoundException('Không tìm thấy trận đấu');
    }

    if (existingMatch.status === 'completed' || existingMatch.status === 'finished') {
      this.logger.warn(`[MATCH-RESULT] ❌ Trận đấu đã hoàn thành trước đó: ${matchId}`);
      throw new BadRequestException('Trận đấu này đã kết thúc và nộp kết quả trước đó');
    }

    if (!dto.playerResults || dto.playerResults.length === 0) {
      throw new BadRequestException('Danh sách kết quả người chơi không được để trống');
    }

    // Lấy tập hợp userId của những người chơi thực sự có trong trận đấu này
    const participantUserIds = new Set(
      existingMatch.match_players.map((mp) => mp.user_id),
    );

    // Kiểm tra từng người chơi trong kết quả gửi lên
    for (const p of dto.playerResults) {
      if (!participantUserIds.has(p.userId)) {
        this.logger.warn(
          `[MATCH-RESULT] ❌ Người chơi ${p.userId} không tham gia trận đấu ID: ${matchId}`,
        );
        throw new BadRequestException(
          `Người chơi với ID "${p.userId}" không có trong trận đấu này`,
        );
      }
    }

    const calculatedRewards: Array<{ userId: string; rewardCoins: number }> = [];

    // Thực hiện cập nhật toàn bộ trong Transaction Atomic
    await this.prisma.$transaction(async (tx) => {
      // Cập nhật từng người chơi (Save Match Player Result & Calculate Match Reward)
      for (const p of dto.playerResults) {
        // Tính toán tiền thưởng
        const rewardCoins = this.calculateMatchReward(p);
        calculatedRewards.push({ userId: p.userId, rewardCoins });

        // 1. Cập nhật kết quả chi tiết người chơi (Save Match Player Result)
        await tx.match_players.update({
          where: {
            match_id_user_id: {
              match_id: matchId,
              user_id: p.userId,
            },
          },
          data: {
            score: p.score,
            rank: p.rank,
            reward_coins: rewardCoins,
          },
        });

        // 2. Cộng coins vào ví của người chơi nếu có thưởng
        if (rewardCoins > 0) {
          await tx.wallets.upsert({
            where: { user_id: p.userId },
            update: {
              coins: { increment: rewardCoins },
              updated_at: new Date(),
            },
            create: {
              user_id: p.userId,
              coins: rewardCoins,
              gems: 0,
            },
          });
        }
      }

      // Cập nhật trạng thái trận đấu thành kết thúc
      await tx.matches.update({
        where: { id: matchId },
        data: {
          status: dto.status || 'completed',
          end_time: new Date(),
        },
      });
    });

    this.logger.log(`[MATCH-RESULT] ✅ Cập nhật kết quả và phát thưởng thành công cho trận ID: ${matchId}`);

    return {
      message: 'Nộp kết quả trận đấu và phát thưởng thành công',
      matchId,
      status: dto.status || 'completed',
      rewardsDistributed: calculatedRewards,
    };
  }

  // =========================================================================
  // Internal Service: Calculate Match Reward (Tính toán phần thưởng)
  // =========================================================================
  calculateMatchReward(playerResult: PlayerResultDto): number {
    // Nếu Game Server đã chỉ định sẵn rewardCoins thì dùng giá trị đó
    if (playerResult.rewardCoins !== undefined && playerResult.rewardCoins !== null) {
      return playerResult.rewardCoins;
    }

    // Logic tính thưởng tự động dựa trên Rank và Điểm số (Score)
    let reward = 0;
    if (playerResult.rank === 1) {
      reward = 100; // Top 1: 100 coins
    } else if (playerResult.rank === 2) {
      reward = 50;  // Top 2: 50 coins
    } else if (playerResult.rank === 3) {
      reward = 30;  // Top 3: 30 coins
    } else {
      reward = 10;  // Khuyến khích tham gia
    }

    // Cộng thêm điểm hiệu năng (mỗi 100 điểm thưởng thêm 5 coins)
    if (playerResult.score > 0) {
      reward += Math.floor(playerResult.score / 100) * 5;
    }

    return reward;
  }

  // =========================================================================
  // Ghi nhận toàn bộ trận đấu khi kết thúc (Record Completed Match)
  // =========================================================================
  async recordCompletedMatch(dto: RecordCompletedMatchDto) {
    this.logger.log(
      `[MATCH-RECORD] 📝 Ghi nhận kết quả trận đấu hoàn chỉnh (Mode: ${dto.gameMode || 'FFA'}, Room: ${dto.roomId || 'N/A'}, Players: ${dto.playerResults?.length || 0})`,
    );

    if (!dto.playerResults || dto.playerResults.length === 0) {
      throw new BadRequestException('Trận đấu phải có ít nhất 1 người chơi');
    }

    // 1. Phân giải người chơi sang User thật trong Database
    const resolvedPlayers: Array<{
      resolvedUserId: string;
      originalId: string;
      score: number;
      rank: number;
      team: string;
      rewardCoins: number;
    }> = [];

    for (const p of dto.playerResults) {
      let user: any = null;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.userId);

      if (isUuid) {
        user = await this.prisma.users.findUnique({ where: { id: p.userId } });
      }

      if (!user && p.userId) {
        user = await this.prisma.users.findFirst({
          where: {
            OR: [
              { username: p.userId },
              { display_name: p.userId },
            ],
          },
        });
      }

      if (user) {
        // Tính coin thưởng theo rank: Hạng 1 = 100, Hạng 2 = 50, Hạng 3 = 30, Hạng 4+ = 10
        let rewardCoins = 10;
        if (p.rank === 1) rewardCoins = 100;
        else if (p.rank === 2) rewardCoins = 50;
        else if (p.rank === 3) rewardCoins = 30;

        resolvedPlayers.push({
          resolvedUserId: user.id,
          originalId: p.userId,
          score: p.score ?? 0,
          rank: p.rank ?? 1,
          team: p.team || 'none',
          rewardCoins,
        });
      }
    }

    if (resolvedPlayers.length === 0) {
      this.logger.warn(
        `[MATCH-RECORD] ⚠️ Không tìm thấy người chơi hợp lệ nào trong DB từ danh sách: ${JSON.stringify(dto.playerResults)}`,
      );
      throw new BadRequestException('Không tìm thấy người chơi hợp lệ nào trong hệ thống');
    }

    // 2. Chống lưu trùng lặp (Deduplication) nếu cùng phòng vừa lưu trong 15 giây qua
    if (dto.roomId) {
      const recentMatch = await this.prisma.matches.findFirst({
        where: {
          game_mode: dto.gameMode || 'FFA',
          status: 'completed',
          end_time: {
            gte: new Date(Date.now() - 15000),
          },
          match_players: {
            some: {
              user_id: resolvedPlayers[0].resolvedUserId,
            },
          },
        },
      });

      if (recentMatch) {
        this.logger.log(
          `[MATCH-RECORD] ⚡ Trận đấu cho Room [${dto.roomId}] vừa được ghi nhận trước đó (Match ID: ${recentMatch.id}). Bỏ qua trùng lặp.`,
        );
        return this.getMatchDetail(recentMatch.id);
      }
    }

    // 3. Tạo trận đấu và lưu kết quả trong Transaction
    const match = await this.prisma.$transaction(async (tx) => {
      const newMatch = await tx.matches.create({
        data: {
          server_id: dto.serverId,
          map_id: dto.mapId,
          game_mode: dto.gameMode || 'FFA',
          status: 'completed',
          start_time: dto.startTime ? new Date(dto.startTime) : new Date(Date.now() - 300000),
          end_time: dto.endTime ? new Date(dto.endTime) : new Date(),
        },
      });

      for (const p of resolvedPlayers) {
        await tx.match_players.create({
          data: {
            match_id: newMatch.id,
            user_id: p.resolvedUserId,
            team: p.team,
            score: p.score,
            rank: p.rank,
            reward_coins: p.rewardCoins,
          },
        });

        // Tự động cộng coin vào ví người chơi
        await tx.wallets.upsert({
          where: { user_id: p.resolvedUserId },
          update: { coins: { increment: p.rewardCoins } },
          create: {
            user_id: p.resolvedUserId,
            coins: p.rewardCoins,
            gems: 0,
          },
        });
      }

      return newMatch;
    });

    this.logger.log(`[MATCH-RECORD] ✅ Đã lưu trận đấu thành công với ID: ${match.id}`);
    return this.getMatchDetail(match.id);
  }

  // =========================================================================
  // 3. GET /api/matches/history - Lịch sử đấu của người chơi
  // =========================================================================
  async getMatchHistory(userId: string, page = 1, limit = 20) {
    this.logger.log(`[MATCH-HISTORY] 📜 Lấy lịch sử trận đấu cho User ID: ${userId}`);

    const skip = (page - 1) * limit;

    const [total, matchPlayers] = await Promise.all([
      this.prisma.match_players.count({ where: { user_id: userId } }),
      this.prisma.match_players.findMany({
        where: { user_id: userId },
        skip,
        take: limit,
        orderBy: {
          matches: {
            start_time: 'desc',
          },
        },
        include: {
          matches: {
            include: {
              maps: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                },
              },
              game_servers: {
                select: {
                  id: true,
                  region: true,
                  server_version: true,
                },
              },
              match_players: {
                orderBy: { rank: 'asc' },
                include: {
                  users: {
                    select: {
                      id: true,
                      username: true,
                      display_name: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    this.logger.log(`[MATCH-HISTORY] ✅ Tìm thấy ${matchPlayers.length}/${total} trận đấu`);

    const formattedData = matchPlayers.map((mp) => ({
      matchId: mp.match_id,
      gameMode: mp.matches?.game_mode,
      status: mp.matches?.status,
      startTime: mp.matches?.start_time,
      endTime: mp.matches?.end_time,
      map: mp.matches?.maps,
      server: mp.matches?.game_servers,
      myResult: {
        team: mp.team,
        score: mp.score,
        rank: mp.rank,
        rewardCoins: mp.reward_coins,
      },
      players: mp.matches?.match_players.map((p) => ({
        userId: p.user_id,
        username: p.users?.username,
        displayName: p.users?.display_name,
        team: p.team,
        score: p.score,
        rank: p.rank,
        rewardCoins: p.reward_coins,
      })),
    }));

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: formattedData,
    };
  }

  // =========================================================================
  // 4. GET /api/matches/{matchId} - Chi tiết một trận đấu
  // =========================================================================
  async getMatchDetail(matchId: string) {
    this.logger.log(`[MATCH-DETAIL] 🔍 Xem chi tiết trận đấu ID: ${matchId}`);

    const match = await this.prisma.matches.findUnique({
      where: { id: matchId },
      include: {
        maps: true,
        game_servers: true,
        match_players: {
          orderBy: { rank: 'asc' },
          include: {
            users: {
              select: {
                id: true,
                username: true,
                display_name: true,
              },
            },
          },
        },
      },
    });

    if (!match) {
      this.logger.warn(`[MATCH-DETAIL] ❌ Không tìm thấy trận đấu: ${matchId}`);
      throw new NotFoundException('Không tìm thấy trận đấu');
    }

    return {
      id: match.id,
      gameMode: match.game_mode,
      status: match.status,
      startTime: match.start_time,
      endTime: match.end_time,
      map: match.maps,
      server: match.game_servers,
      players: match.match_players.map((mp) => ({
        userId: mp.user_id,
        username: mp.users?.username,
        displayName: mp.users?.display_name,
        team: mp.team,
        score: mp.score,
        rank: mp.rank,
        rewardCoins: mp.reward_coins,
      })),
    };
  }
}
