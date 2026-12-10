import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMapDto } from './dto/create-map.dto';
import { UpdateMapDto } from './dto/update-map.dto';

@Injectable()
export class MapsService {
  private readonly logger = new Logger('MapsService');

  constructor(private readonly prisma: PrismaService) {}

  async createMap(dto: CreateMapDto) {
    this.logger.log(`[MAP-CREATE] 🗺️ Tạo bản đồ mới: "${dto.name}" (Code: ${dto.code})`);

    const existing = await this.prisma.maps.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      this.logger.warn(`[MAP-CREATE] ❌ Mã code bản đồ đã tồn tại: ${dto.code}`);
      throw new BadRequestException(`Map with code "${dto.code}" already exists`);
    }

    const map = await this.prisma.maps.create({
      data: {
        code: dto.code,
        name: dto.name,
        description: dto.description,
        max_players: dto.maxPlayers ?? 4,
        is_active: dto.isActive ?? true,
      },
    });

    this.logger.log(`[MAP-CREATE] ✅ Tạo bản đồ thành công ID: ${map.id}`);
    return map;
  }

  async getAdminMaps(page = 1, limit = 20, search?: string, isActive?: boolean) {
    this.logger.log(
      `[MAPS-ADMIN] 🗺️ Lấy danh sách bản đồ (Page: ${page}, Search: "${search || ''}", Active: ${isActive ?? 'Tất cả'})`,
    );

    const skip = (page - 1) * limit;
    const where: any = {};

    if (isActive !== undefined) {
      where.is_active = isActive;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { code: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, maps] = await Promise.all([
      this.prisma.maps.count({ where }),
      this.prisma.maps.findMany({
        where,
        skip,
        take: limit,
        orderBy: { id: 'asc' },
        include: {
          _count: {
            select: { matches: true },
          },
        },
      }),
    ]);

    this.logger.log(`[MAPS-ADMIN] ✅ Tìm thấy ${maps.length}/${total} bản đồ`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: maps.map((m) => ({
        id: m.id,
        code: m.code,
        name: m.name,
        description: m.description,
        maxPlayers: m.max_players,
        isActive: m.is_active,
        createdAt: m.created_at,
        totalMatchesPlayed: m._count.matches,
      })),
    };
  }

  async getActiveMaps() {
    this.logger.log(`[MAPS-ACTIVE] 🎮 Lấy danh sách các bản đồ đang hoạt động`);

    const maps = await this.prisma.maps.findMany({
      where: { is_active: true },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        code: true,
        name: true,
        description: true,
        max_players: true,
      },
    });

    this.logger.log(`[MAPS-ACTIVE] ✅ Tìm thấy ${maps.length} bản đồ đang mở`);
    return maps;
  }

  async getMapDetail(mapId: number) {
    this.logger.log(`[MAP-DETAIL] 🔍 Xem chi tiết bản đồ ID: ${mapId}`);

    const map = await this.prisma.maps.findUnique({
      where: { id: mapId },
      include: {
        _count: {
          select: { matches: true },
        },
      },
    });

    if (!map) {
      this.logger.warn(`[MAP-DETAIL] ❌ Không tìm thấy bản đồ ID: ${mapId}`);
      throw new NotFoundException(`Map not found with ID: ${mapId}`);
    }

    return {
      id: map.id,
      code: map.code,
      name: map.name,
      description: map.description,
      maxPlayers: map.max_players,
      isActive: map.is_active,
      createdAt: map.created_at,
      totalMatchesPlayed: map._count.matches,
    };
  }

  async updateMap(mapId: number, dto: UpdateMapDto) {
    this.logger.log(`[MAP-UPDATE] ✏️ Cập nhật bản đồ ID: ${mapId}`);

    const existing = await this.prisma.maps.findUnique({
      where: { id: mapId },
    });

    if (!existing) {
      this.logger.warn(`[MAP-UPDATE] ❌ Không tìm thấy bản đồ ID: ${mapId}`);
      throw new NotFoundException(`Map not found with ID: ${mapId}`);
    }

    if (dto.code && dto.code !== existing.code) {
      const duplicateCode = await this.prisma.maps.findUnique({
        where: { code: dto.code },
      });
      if (duplicateCode) {
        throw new BadRequestException(`Map code "${dto.code}" is already in use`);
      }
    }

    const updated = await this.prisma.maps.update({
      where: { id: mapId },
      data: {
        ...(dto.code && { code: dto.code }),
        ...(dto.name && { name: dto.name }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.maxPlayers !== undefined && { max_players: dto.maxPlayers }),
        ...(dto.isActive !== undefined && { is_active: dto.isActive }),
      },
    });

    this.logger.log(`[MAP-UPDATE] ✅ Cập nhật bản đồ "${updated.name}" thành công`);
    return updated;
  }

  async deleteMap(mapId: number) {
    this.logger.log(`[MAP-DELETE] 🗑️ Yêu cầu xóa bản đồ ID: ${mapId}`);

    const existing = await this.prisma.maps.findUnique({
      where: { id: mapId },
    });

    if (!existing) {
      this.logger.warn(`[MAP-DELETE] ❌ Không tìm thấy bản đồ ID: ${mapId}`);
      throw new NotFoundException(`Map not found with ID: ${mapId}`);
    }

    const matchCount = await this.prisma.matches.count({
      where: { map_id: mapId },
    });

    if (matchCount > 0) {
      const deactivated = await this.prisma.maps.update({
        where: { id: mapId },
        data: { is_active: false },
      });

      this.logger.log(
        `[MAP-DELETE] ⚠️ Bản đồ đã có ${matchCount} trận đấu. Đã chuyển trạng thái sang vô hiệu hóa (is_active: false)`,
      );

      return {
        message: `Map "${deactivated.name}" has had ${matchCount} matches played, so it was set to inactive (is_active: false) to preserve match history`,
        map: deactivated,
      };
    }

    await this.prisma.maps.delete({
      where: { id: mapId },
    });

    this.logger.log(`[MAP-DELETE] ✅ Đã xóa vĩnh viễn bản đồ ID: ${mapId}`);

    return {
      message: `Permanently deleted map "${existing.name}" successfully`,
    };
  }
}
