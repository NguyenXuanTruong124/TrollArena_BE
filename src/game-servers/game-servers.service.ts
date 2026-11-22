import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGameServerDto } from './dto/create-game-server.dto';
import { UpdateGameServerDto } from './dto/update-game-server.dto';

@Injectable()
export class GameServersService {
  private readonly logger = new Logger('GameServersService');

  constructor(private readonly prisma: PrismaService) {}

  // =========================================================================
  // 1. POST /api/admin/game-servers - Tạo máy chủ game mới
  // =========================================================================
  async create(dto: CreateGameServerDto) {
    const ip = dto.ipAddress || dto.ip_address;
    if (!ip) {
      throw new BadRequestException('Server IP address (ipAddress) cannot be empty');
    }

    const version = dto.serverVersion || dto.server_version;
    if (!version) {
      throw new BadRequestException('Server version (serverVersion) cannot be empty');
    }

    const maxPlayers =
      dto.maxPlayers !== undefined
        ? dto.maxPlayers
        : dto.max_players !== undefined
          ? dto.max_players
          : 4;

    const currentPlayers =
      dto.currentPlayers !== undefined
        ? dto.currentPlayers
        : dto.current_players !== undefined
          ? dto.current_players
          : 0;

    this.logger.log(
      `[SERVER-CREATE] 🖥️ Tạo game server mới: ${ip}:${dto.port} (Region: ${dto.region || 'asia'})`,
    );

    const existing = await this.prisma.game_servers.findFirst({
      where: {
        ip_address: ip,
        port: dto.port,
      },
    });

    if (existing) {
      this.logger.warn(`[SERVER-CREATE] ❌ Trùng lặp IP và Port: ${ip}:${dto.port}`);
      throw new BadRequestException(
        `Server with address ${ip}:${dto.port} already exists in the system`,
      );
    }

    const server = await this.prisma.game_servers.create({
      data: {
        ip_address: ip,
        port: dto.port,
        region: dto.region || 'asia',
        server_version: version,
        status: dto.status || 'online',
        max_players: maxPlayers,
        current_players: currentPlayers,
        last_heartbeat: new Date(),
      },
    });

    this.logger.log(`[SERVER-CREATE] ✅ Tạo game server thành công ID: ${server.id}`);
    return server;
  }

  // =========================================================================
  // 2. GET /api/admin/game-servers - Danh sách quản lý máy chủ
  // =========================================================================
  async findAll(
    page = 1,
    limit = 20,
    search?: string,
    region?: string,
    status?: string,
  ) {
    this.logger.log(
      `[SERVERS-ADMIN] 📋 Lấy danh sách máy chủ game (Page: ${page}, Search: "${search || ''}", Region: "${region || ''}", Status: "${status || ''}")`,
    );

    const skip = (page - 1) * limit;
    const where: any = {};

    if (region) {
      where.region = { equals: region, mode: 'insensitive' };
    }

    if (status) {
      where.status = { equals: status, mode: 'insensitive' };
    }

    if (search) {
      where.OR = [
        { ip_address: { contains: search, mode: 'insensitive' } },
        { server_version: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, servers] = await Promise.all([
      this.prisma.game_servers.count({ where }),
      this.prisma.game_servers.findMany({
        where,
        skip,
        take: limit,
        orderBy: { last_heartbeat: 'desc' },
        include: {
          _count: {
            select: { matches: true },
          },
        },
      }),
    ]);

    this.logger.log(`[SERVERS-ADMIN] ✅ Tìm thấy ${servers.length}/${total} máy chủ`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: servers.map((s) => ({
        id: s.id,
        ipAddress: s.ip_address,
        port: s.port,
        region: s.region,
        serverVersion: s.server_version,
        status: s.status,
        currentPlayers: s.current_players,
        maxPlayers: s.max_players,
        lastHeartbeat: s.last_heartbeat,
        totalMatches: s._count?.matches || 0,
      })),
    };
  }

  // =========================================================================
  // 3. GET /api/admin/game-servers/{serverId} - Xem chi tiết máy chủ
  // =========================================================================
  async findOne(id: string) {
    this.logger.log(`[SERVER-DETAIL] 🔍 Lấy chi tiết máy chủ ID: ${id}`);

    const server = await this.prisma.game_servers.findUnique({
      where: { id },
      include: {
        matches: {
          take: 5,
          orderBy: { start_time: 'desc' },
          include: {
            maps: true,
            _count: {
              select: { match_players: true },
            },
          },
        },
      },
    });

    if (!server) {
      this.logger.warn(`[SERVER-DETAIL] ❌ Không tìm thấy máy chủ ID: ${id}`);
      throw new NotFoundException(`Game server not found with ID: ${id}`);
    }

    return {
      id: server.id,
      ipAddress: server.ip_address,
      port: server.port,
      region: server.region,
      serverVersion: server.server_version,
      status: server.status,
      currentPlayers: server.current_players,
      maxPlayers: server.max_players,
      lastHeartbeat: server.last_heartbeat,
      recentMatches: server.matches.map((m) => ({
        id: m.id,
        mapName: m.maps?.name || 'Unknown',
        gameMode: m.game_mode,
        status: m.status,
        playerCount: m._count?.match_players || 0,
        startTime: m.start_time,
        endTime: m.end_time,
      })),
    };
  }

  // =========================================================================
  // 4. PATCH /api/admin/game-servers/{serverId} - Cập nhật máy chủ
  // =========================================================================
  async update(id: string, dto: UpdateGameServerDto) {
    this.logger.log(`[SERVER-UPDATE] ✏️ Cập nhật máy chủ ID: ${id}`);

    const existing = await this.prisma.game_servers.findUnique({
      where: { id },
    });

    if (!existing) {
      this.logger.warn(`[SERVER-UPDATE] ❌ Không tìm thấy máy chủ ID: ${id}`);
      throw new NotFoundException(`Game server not found with ID: ${id}`);
    }

    const targetIp = dto.ipAddress || dto.ip_address || existing.ip_address;
    const targetPort = dto.port !== undefined ? dto.port : existing.port;

    // Kiểm tra trùng IP:Port với máy chủ khác
    if (targetIp !== existing.ip_address || targetPort !== existing.port) {
      const duplicate = await this.prisma.game_servers.findFirst({
        where: {
          ip_address: targetIp,
          port: targetPort,
          NOT: { id },
        },
      });

      if (duplicate) {
        this.logger.warn(
          `[SERVER-UPDATE] ❌ Trùng lặp địa chỉ máy chủ: ${targetIp}:${targetPort}`,
        );
        throw new BadRequestException(
          `Server address ${targetIp}:${targetPort} already exists in the system`,
        );
      }
    }

    // Validate số lượng người chơi nếu có cập nhật
    const targetMaxPlayers =
      dto.maxPlayers !== undefined
        ? dto.maxPlayers
        : dto.max_players !== undefined
          ? dto.max_players
          : (existing.max_players ?? 4);

    const targetCurrentPlayers =
      dto.currentPlayers !== undefined
        ? dto.currentPlayers
        : dto.current_players !== undefined
          ? dto.current_players
          : (existing.current_players ?? 0);

    if (targetCurrentPlayers < 0) {
      throw new BadRequestException('Current players count cannot be less than 0');
    }

    if (targetMaxPlayers <= 0) {
      throw new BadRequestException('Max players count must be greater than 0');
    }

    if (targetCurrentPlayers > targetMaxPlayers) {
      throw new BadRequestException(
        `Current players count (${targetCurrentPlayers}) exceeds server maximum capacity (${targetMaxPlayers})`,
      );
    }

    const updated = await this.prisma.game_servers.update({
      where: { id },
      data: {
        ip_address: targetIp,
        port: targetPort,
        ...(dto.region !== undefined && { region: dto.region }),
        ...((dto.serverVersion || dto.server_version) && {
          server_version: dto.serverVersion || dto.server_version,
        }),
        ...(dto.status && { status: dto.status }),
        max_players: targetMaxPlayers,
        current_players: targetCurrentPlayers,
      },
    });

    this.logger.log(`[SERVER-UPDATE] ✅ Cập nhật máy chủ "${updated.ip_address}:${updated.port}" thành công`);
    return updated;
  }

  // =========================================================================
  // 5. DELETE /api/admin/game-servers/{serverId} - Xóa / Vô hiệu hóa máy chủ
  // =========================================================================
  async remove(id: string) {
    this.logger.log(`[SERVER-DELETE] 🗑️ Yêu cầu xóa máy chủ ID: ${id}`);

    const existing = await this.prisma.game_servers.findUnique({
      where: { id },
    });

    if (!existing) {
      this.logger.warn(`[SERVER-DELETE] ❌ Không tìm thấy máy chủ ID: ${id}`);
      throw new NotFoundException(`Game server not found with ID: ${id}`);
    }

    const matchCount = await this.prisma.matches.count({
      where: { server_id: id },
    });

    if (matchCount > 0) {
      const offlineServer = await this.prisma.game_servers.update({
        where: { id },
        data: { status: 'offline' },
      });

      this.logger.log(
        `[SERVER-DELETE] ⚠️ Server đã phục vụ ${matchCount} trận đấu. Chuyển trạng thái sang offline`,
      );

      return {
        message: `Game server has served ${matchCount} matches in history, status set to "offline" to preserve data`,
        server: offlineServer,
      };
    }

    await this.prisma.game_servers.delete({
      where: { id },
    });

    this.logger.log(`[SERVER-DELETE] ✅ Đã xóa vĩnh viễn máy chủ ID: ${id}`);

    return {
      message: `Permanently deleted game server ${existing.ip_address}:${existing.port} successfully`,
    };
  }

  // =========================================================================
  // 6. PATCH /api/game-servers/{serverId}/heartbeat - Game Server báo nhịp tim
  // =========================================================================
  async heartbeat(id: string, currentPlayers?: number) {
    const existing = await this.prisma.game_servers.findUnique({
      where: { id },
    });

    if (!existing) {
      throw new NotFoundException('Game server not found');
    }

    if (
      currentPlayers !== undefined &&
      currentPlayers !== null &&
      !isNaN(currentPlayers)
    ) {
      if (currentPlayers < 0) {
        throw new BadRequestException(
          'Current players count is invalid (cannot be negative)',
        );
      }

      const maxPlayers = existing.max_players ?? 4;
      if (currentPlayers > maxPlayers) {
        this.logger.warn(
          `[SERVER-HEARTBEAT] ❌ Vượt quá sức chứa tối đa: Server ID ${id} (Current: ${currentPlayers} > Max: ${maxPlayers})`,
        );
        throw new BadRequestException(
          `Current players count (${currentPlayers}) exceeds server maximum capacity (${maxPlayers})`,
        );
      }
    }

    const updated = await this.prisma.game_servers.update({
      where: { id },
      data: {
        last_heartbeat: new Date(),
        status: 'online',
        ...(currentPlayers !== undefined &&
          currentPlayers !== null &&
          !isNaN(currentPlayers) && { current_players: currentPlayers }),
      },
    });

    return {
      message: 'Heartbeat acknowledged',
      serverId: id,
      lastHeartbeat: updated.last_heartbeat,
      currentPlayers: updated.current_players,
    };
  }

  // =========================================================================
  // 7. GET /api/game-servers - Danh sách server online cho Unity Client
  // =========================================================================
  async getActiveServers(region?: string) {
    this.logger.log(`[SERVERS-ACTIVE] 🎮 Lấy danh sách máy chủ online (Region: ${region || 'Tất cả'})`);

    const where: any = {
      status: 'online',
    };

    if (region) {
      where.region = { equals: region, mode: 'insensitive' };
    }

    const servers = await this.prisma.game_servers.findMany({
      where,
      orderBy: { current_players: 'asc' },
      select: {
        id: true,
        ip_address: true,
        port: true,
        region: true,
        server_version: true,
        status: true,
        current_players: true,
        max_players: true,
      },
    });

    return servers;
  }
}
