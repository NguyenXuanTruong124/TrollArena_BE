import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMatchDto } from './dto/create-match.dto';
import { SubmitMatchResultDto, PlayerResultDto } from './dto/submit-match-result.dto';
import { RecordCompletedMatchDto } from './dto/record-completed-match.dto';

@Injectable()
export class MatchesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('MatchesService');
  private readonly recentSubmissionLocks = new Map<string, { timestamp: number; matchId: string }>();
  private staleCleanupInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    // Quét ngầm mỗi 60 giây để tự động giải phóng tài khoản bị kẹt do crash / timeout
    this.staleCleanupInterval = setInterval(() => {
      this.autoCleanupStaleInMatchPlayers().catch((err) => {
        this.logger.error(`[MATCH-CLEANUP] Lỗi khi quét giải phóng trận treo: ${err.message}`);
      });
    }, 60 * 1000);
    this.logger.log('[MATCH-CLEANUP] ⏱️ Đã kích hoạt tiến trình quét ngầm giải phóng trận treo (chu kỳ 60s)');
  }

  onModuleDestroy() {
    if (this.staleCleanupInterval) {
      clearInterval(this.staleCleanupInterval);
      this.staleCleanupInterval = null;
    }
  }

  async autoCleanupStaleInMatchPlayers() {
    const timeoutMinutes = parseInt(this.configService.get<string>('MATCH_TIMEOUT_MINUTES') || '10', 10);
    const thresholdDate = new Date(Date.now() - timeoutMinutes * 60 * 1000);

    const result = await this.prisma.users.updateMany({
      where: {
        is_in_match: true,
        OR: [
          { match_started_at: { lt: thresholdDate } },
          { match_started_at: null },
        ],
      },
      data: {
        is_in_match: false,
        match_started_at: null,
      },
    });

    if (result.count > 0) {
      this.logger.warn(
        `[MATCH-CLEANUP] 🔓 Tự động giải phóng ${result.count} tài khoản bị kẹt trong trận đấu (Timeout > ${timeoutMinutes} phút)`,
      );
    }
  }

  // =========================================================================
  // 1. POST /api/matches - Tạo bản ghi trận đấu (Create Match Record)
  // =========================================================================
  async createMatch(dto: CreateMatchDto) {
    this.logger.log(
      `[MATCH-CREATE] 🎮 Bắt đầu khởi tạo trận đấu mới (Mode: ${dto.gameMode || 'battle_royale'}, Map: ${dto.mapId || 'Mặc định'}, Players: ${dto.players?.length || 0})`,
    );

    if (!dto.players || dto.players.length === 0) {
      throw new BadRequestException('Match must have at least 1 player');
    }

    // Kiểm tra trùng lặp người chơi trong danh sách tạo trận
    const playerUserIds = dto.players.map((p) => p.userId);
    const uniqueUserIds = new Set(playerUserIds);
    if (uniqueUserIds.size !== playerUserIds.length) {
      throw new BadRequestException('Duplicate players in match list');
    }

    // Kiểm tra tất cả người chơi có tồn tại trong hệ thống không
    for (const p of dto.players) {
      const user = await this.prisma.users.findUnique({
        where: { id: p.userId },
      });
      if (!user) {
        this.logger.warn(`[MATCH-CREATE] ❌ User ID không tồn tại: ${p.userId}`);
        throw new NotFoundException(`Player with ID "${p.userId}" does not exist in the system`);
      }
    }

    // Kiểm tra map nếu có truyền
    if (dto.mapId) {
      const map = await this.prisma.maps.findUnique({
        where: { id: dto.mapId },
      });
      if (!map) {
        this.logger.warn(`[MATCH-CREATE] ❌ Map ID không tồn tại: ${dto.mapId}`);
        throw new NotFoundException('Map not found');
      }
    }

    // Thực hiện tạo match và các match_players trong Transaction
    const match = await this.prisma.$transaction(async (tx) => {
      const newMatch = await tx.matches.create({
        data: {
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

      // Đánh dấu người chơi đang trong trận đấu
      await tx.users.updateMany({
        where: { id: { in: dto.players.map((p) => p.userId) } },
        data: {
          is_in_match: true,
          match_started_at: new Date(),
        },
      });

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
      throw new NotFoundException('Match not found');
    }

    if (existingMatch.status === 'completed' || existingMatch.status === 'finished') {
      this.logger.warn(`[MATCH-RESULT] ❌ Trận đấu đã hoàn thành trước đó: ${matchId}`);
      throw new BadRequestException('This match has already ended and results were submitted');
    }

    if (!dto.playerResults || dto.playerResults.length === 0) {
      throw new BadRequestException('Player results list cannot be empty');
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
          `Player with ID "${p.userId}" is not in this match`,
        );
      }
    }

    const calculatedRewards: Array<{ userId: string; rewardCoins: number }> = [];

    // Thực hiện cập nhật toàn bộ trong Transaction Atomic
    await this.prisma.$transaction(async (tx) => {
      // Cập nhật từng người chơi (Save Match Player Result & Calculate Match Reward)
      const is2v2Draw =
        (existingMatch.game_mode || '').toUpperCase() === '2V2' &&
        !dto.playerResults.some((item) => (item.rank ?? 0) === 1);

      for (const p of dto.playerResults) {
        // Tính toán tiền thưởng
        const rewardCoins = this.calculateMatchReward(p, existingMatch.game_mode, is2v2Draw);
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

      // Giải phóng trạng thái đang trong trận cho các người chơi
      await tx.users.updateMany({
        where: { id: { in: dto.playerResults.map((p) => p.userId) } },
        data: {
          is_in_match: false,
          match_started_at: null,
        },
      });
    });

    this.logger.log(`[MATCH-RESULT] ✅ Cập nhật kết quả và phát thưởng thành công cho trận ID: ${matchId}`);

    return {
      message: 'Match result submitted and rewards distributed successfully',
      matchId,
      status: dto.status || 'completed',
      rewardsDistributed: calculatedRewards,
    };
  }

  // =========================================================================
  // Lấy cấu hình phần thưởng coin từ file .env (Rewards Config)
  // =========================================================================
  getRewardsConfig() {
    return {
      rank1: Number(this.configService.get('MATCH_REWARD_RANK_1', 100)),
      rank2: Number(this.configService.get('MATCH_REWARD_RANK_2', 50)),
      rank3: Number(this.configService.get('MATCH_REWARD_RANK_3', 30)),
      rankDefault: Number(this.configService.get('MATCH_REWARD_RANK_DEFAULT', 10)),
      twoVsTwoWin: Number(this.configService.get('MATCH_2V2_REWARD_WIN', 100)),
      twoVsTwoDraw: Number(this.configService.get('MATCH_2V2_REWARD_DRAW', 50)),
      twoVsTwoLose: Number(this.configService.get('MATCH_2V2_REWARD_LOSE', 50)),
    };
  }

  // =========================================================================
  // Internal Service: Calculate Match Reward (Tính toán phần thưởng)
  // =========================================================================
  calculateMatchReward(
    playerResult: PlayerResultDto,
    gameMode?: string | null,
    is2v2Draw = false,
  ): number {
    // Nếu Game Server đã chỉ định sẵn rewardCoins hợp lệ (>= 0, ví dụ 0 coin cho người out) thì dùng giá trị đó
    if (playerResult.rewardCoins !== undefined && playerResult.rewardCoins !== null && playerResult.rewardCoins >= 0) {
      return playerResult.rewardCoins;
    }

    // Chế độ 2V2: đọc cấu hình riêng từ .env (Thắng / Hòa / Thua)
    if ((gameMode || '').toUpperCase() === '2V2') {
      const twoVsTwoWin = Number(this.configService.get('MATCH_2V2_REWARD_WIN', 100));
      const twoVsTwoDraw = Number(this.configService.get('MATCH_2V2_REWARD_DRAW', 50));
      const twoVsTwoLose = Number(this.configService.get('MATCH_2V2_REWARD_LOSE', 50));

      if (is2v2Draw) {
        return twoVsTwoDraw;
      }
      return playerResult.rank === 1 ? twoVsTwoWin : twoVsTwoLose;
    }

    // Đọc cấu hình thưởng coin FFA từ file .env (có giá trị mặc định an toàn)
    const rank1Coins = Number(this.configService.get('MATCH_REWARD_RANK_1', 100));
    const rank2Coins = Number(this.configService.get('MATCH_REWARD_RANK_2', 50));
    const rank3Coins = Number(this.configService.get('MATCH_REWARD_RANK_3', 30));
    const rankDefaultCoins = Number(this.configService.get('MATCH_REWARD_RANK_DEFAULT', 10));

    // Logic tính thưởng tự động dựa trên Rank lấy từ file .env
    if (playerResult.rank === 1) {
      return rank1Coins;
    } else if (playerResult.rank === 2) {
      return rank2Coins;
    } else if (playerResult.rank === 3) {
      return rank3Coins;
    } else {
      return rankDefaultCoins;
    }
  }

  // =========================================================================
  // Ghi nhận toàn bộ trận đấu khi kết thúc (Record Completed Match)
  // =========================================================================
  async recordCompletedMatch(dto: RecordCompletedMatchDto) {
    this.logger.log(
      `[MATCH-RECORD] 📝 Ghi nhận kết quả trận đấu hoàn chỉnh (Mode: ${dto.gameMode || 'FFA'}, Room: ${dto.roomId || 'N/A'}, Players: ${dto.playerResults?.length || 0})`,
    );

    if (!dto.playerResults || dto.playerResults.length === 0) {
      throw new BadRequestException('Match must have at least 1 player');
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

    const is2v2Draw =
      (dto.gameMode || 'FFA').toUpperCase() === '2V2' &&
      !dto.playerResults.some((item) => (item.rank ?? 0) === 1);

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
        // Tính coin thưởng thông qua hàm tập trung calculateMatchReward
        const rewardCoins = this.calculateMatchReward(
          {
            userId: user.id,
            score: p.score ?? 0,
            rank: p.rank ?? 1,
            rewardCoins: p.rewardCoins,
          },
          dto.gameMode || 'FFA',
          is2v2Draw,
        );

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
      throw new BadRequestException('No valid players found in the system');
    }

    // 2. Chống lưu trùng lặp (Deduplication) - ngăn việc nhiều request cùng gửi kết quả gây cộng coin 2 lần:
    // 2.1. Nếu có sessionId duy nhất, kiểm tra trực tiếp trong DB
    if (dto.sessionId) {
      const existingSessionMatch = await this.prisma.matches.findUnique({
        where: { session_id: dto.sessionId },
      });
      if (existingSessionMatch) {
        this.logger.log(
          `[MATCH-RECORD] ⚡ Trận đấu Session [${dto.sessionId}] đã được ghi nhận trước đó (Match ID: ${existingSessionMatch.id}). Bỏ qua trùng lặp.`,
        );
        return this.getMatchDetail(existingSessionMatch.id);
      }
    }

    const playerUserIds = resolvedPlayers.map((p) => p.resolvedUserId);
    const lockKey = dto.sessionId 
      ? `session:${dto.sessionId}`
      : (dto.roomId && dto.roomId.trim())
        ? `room:${dto.roomId.trim()}`
        : `players:${[...playerUserIds].sort().join(':')}`;

    const now = Date.now();

    // 2.2. Kiểm tra trong bộ nhớ tạm thời (In-Memory Lock - chặn ngay lập tức request từ client thứ 2)
    const existingLock = this.recentSubmissionLocks.get(lockKey);
    if (existingLock && now - existingLock.timestamp < 45000) {
      this.logger.log(
        `[MATCH-RECORD] ⚡ Trận đấu [${lockKey}] vừa được lưu cách đây ${Math.round((now - existingLock.timestamp) / 1000)}s (Match ID: ${existingLock.matchId}). Bỏ qua trùng lặp từ client khác, không cộng coin lần 2.`,
      );
      return this.getMatchDetail(existingLock.matchId);
    }

    // 2.3. Kiểm tra trong Database (nếu có trận vừa kết thúc trong vòng 45 giây chứa các người chơi này)
    const recentMatch = await this.prisma.matches.findFirst({
      where: {
        game_mode: dto.gameMode || 'FFA',
        status: 'completed',
        end_time: {
          gte: new Date(Date.now() - 45000),
        },
        match_players: {
          some: {
            user_id: { in: playerUserIds },
          },
        },
      },
      orderBy: {
        end_time: 'desc',
      },
    });

    if (recentMatch) {
      this.logger.log(
        `[MATCH-RECORD] ⚡ Trận đấu cho nhóm người chơi vừa được ghi nhận trong DB (Match ID: ${recentMatch.id}). Bỏ qua trùng lặp để tránh cộng coin lần 2.`,
      );
      this.recentSubmissionLocks.set(lockKey, { timestamp: now, matchId: recentMatch.id });
      return this.getMatchDetail(recentMatch.id);
    }

    // 3. Tạo trận đấu và lưu kết quả trong Transaction Nguyên tử (Atomic Transaction)
    let match;
    try {
      match = await this.prisma.$transaction(async (tx) => {
        const calculatedEndTime = dto.endTime ? new Date(dto.endTime) : new Date();
        let calculatedStartTime: Date;
        if (dto.startTime) {
          calculatedStartTime = new Date(dto.startTime);
        } else if (dto.durationSeconds && dto.durationSeconds > 0) {
          calculatedStartTime = new Date(calculatedEndTime.getTime() - dto.durationSeconds * 1000);
        } else {
          calculatedStartTime = new Date(calculatedEndTime.getTime() - 60000);
        }

        const newMatch = await tx.matches.create({
          data: {
            session_id: dto.sessionId || undefined,
            map_id: dto.mapId,
            game_mode: dto.gameMode || 'FFA',
            status: 'completed',
            start_time: calculatedStartTime,
            end_time: calculatedEndTime,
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

          // Tự động cộng coin vào ví người chơi nếu có thưởng coin (người out nhận 0 coin)
          if (p.rewardCoins > 0) {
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
        }

        // Giải phóng trạng thái đang trong trận cho các người chơi
        await tx.users.updateMany({
          where: { id: { in: resolvedPlayers.map((p) => p.resolvedUserId) } },
          data: {
            is_in_match: false,
            match_started_at: null,
          },
        });

        return newMatch;
      });
    } catch (err: any) {
      // Bắt lỗi Unique Constraint P2002 nếu 2 request cùng chọc vào DB cùng 1 microsecond
      if (err?.code === 'P2002' && dto.sessionId) {
        this.logger.warn(`[MATCH-RECORD] 🛡️ Bắt lỗi trùng khóa Unique session_id [${dto.sessionId}] ở tầng DB Atomic. Tự động trả về trận đã lưu.`);
        const existing = await this.prisma.matches.findUnique({ where: { session_id: dto.sessionId } });
        if (existing) return this.getMatchDetail(existing.id);
      }
      throw err;
    }

    // Cập nhật lock sau khi lưu thành công
    this.recentSubmissionLocks.set(lockKey, { timestamp: now, matchId: match.id });

    // Dọn dẹp cache cũ nếu danh sách quá lớn
    if (this.recentSubmissionLocks.size > 100) {
      for (const [k, v] of this.recentSubmissionLocks.entries()) {
        if (now - v.timestamp > 300000) {
          this.recentSubmissionLocks.delete(k);
        }
      }
    }

    this.logger.log(`[MATCH-RECORD] ✅ Đã lưu trận đấu thành công với ID: ${match.id}`);
    return this.getMatchDetail(match.id);
  }

  // =========================================================================
  // 3. GET /api/matches/history - Lịch sử đấu của người chơi
  // =========================================================================
  async getMatchHistory(userId: string, page = 1, limit = 20) {
    this.logger.log(`[MATCH-HISTORY] 📜 Lấy lịch sử trận đấu (3 ngày gần nhất) cho User ID: ${userId}`);

    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const safeLimit = Number.isFinite(limit) && limit >= 1 ? Math.floor(limit) : 20;
    const skip = (safePage - 1) * safeLimit;
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);

    const where = {
      user_id: userId,
      matches: {
        OR: [
          { end_time: { gte: threeDaysAgo } },
          { end_time: null, start_time: { gte: threeDaysAgo } },
        ],
      },
    };

    const [total, matchPlayers] = await Promise.all([
      this.prisma.match_players.count({ where }),
      this.prisma.match_players.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy: [
          {
            matches: {
              end_time: { sort: 'desc', nulls: 'last' },
            },
          },
          {
            matches: {
              start_time: { sort: 'desc', nulls: 'last' },
            },
          },
        ],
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
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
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
      throw new NotFoundException('Match not found');
    }

    return {
      id: match.id,
      gameMode: match.game_mode,
      status: match.status,
      startTime: match.start_time,
      endTime: match.end_time,
      map: match.maps,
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

  // =========================================================================
  // Đánh dấu người chơi bắt đầu vào trận
  // =========================================================================
  async setPlayersInMatch(userIds: string[]) {
    if (!userIds || userIds.length === 0) return { success: true, count: 0 };
    await this.prisma.users.updateMany({
      where: { id: { in: userIds } },
      data: {
        is_in_match: true,
        match_started_at: new Date(),
      },
    });
    this.logger.log(`[MATCH-START] 🎮 Đã đặt is_in_match = true cho ${userIds.length} người chơi`);
    return { success: true, count: userIds.length };
  }

  // =========================================================================
  // Giải phóng trạng thái đang trong trận khi thoát trận / kết thúc
  // =========================================================================
  async clearPlayersInMatch(userIds: string[]) {
    if (!userIds || userIds.length === 0) return { success: true, count: 0 };
    await this.prisma.users.updateMany({
      where: { id: { in: userIds } },
      data: {
        is_in_match: false,
        match_started_at: null,
      },
    });
    this.logger.log(`[MATCH-END] 🏁 Đã giải phóng is_in_match = false cho ${userIds.length} người chơi`);
    return { success: true, count: userIds.length };
  }
}
