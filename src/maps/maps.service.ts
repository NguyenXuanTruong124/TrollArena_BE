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

  // =========================================================================
  // 1. POST /api/admin/maps - Tạo mới bản đồ (Create Map - Admin)
  // =========================================================================
  async createMap(dto: CreateMapDto) {
    this.logger.log(`[MAP-CREATE] 🗺️ Tạo bản đồ mới: "${dto.name}" (Code: ${dto.code})`);

    const existing = await this.prisma.maps.findUnique({
      where: { code: dto.code },
    });

    if (existing) {
      this.logger.warn(`[MAP-CREATE] ❌ Mã code bản đồ đã tồn tại: ${dto.code}`);
      throw new BadRequestException(`Bản đồ với mã code "${dto.code}" đã tồn tại`);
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

  // =========================================================================
  // 2. GET /api/admin/maps - Danh sách bản đồ quản lý (Get Maps - Admin)
  // =========================================================================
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

  // =========================================================================
  // 3. GET /api/maps - Lấy danh sách bản đồ đang mở hoạt động (Client / Unity)
  // =========================================================================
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

  // =========================================================================
  // 4. GET /api/admin/maps/{mapId} - Chi tiết bản đồ
  // =========================================================================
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
      throw new NotFoundException(`Không tìm thấy bản đồ với ID: ${mapId}`);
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

  // =========================================================================
  // 5. PATCH /api/admin/maps/{mapId} - Cập nhật bản đồ (Update Map - Admin)
  // =========================================================================
  async updateMap(mapId: number, dto: UpdateMapDto) {
    this.logger.log(`[MAP-UPDATE] ✏️ Cập nhật bản đồ ID: ${mapId}`);

    const existing = await this.prisma.maps.findUnique({
      where: { id: mapId },
    });

    if (!existing) {
      this.logger.warn(`[MAP-UPDATE] ❌ Không tìm thấy bản đồ ID: ${mapId}`);
      throw new NotFoundException(`Không tìm thấy bản đồ với ID: ${mapId}`);
    }

    if (dto.code && dto.code !== existing.code) {
      const duplicateCode = await this.prisma.maps.findUnique({
        where: { code: dto.code },
      });
      if (duplicateCode) {
        throw new BadRequestException(`Mã bản đồ "${dto.code}" đã được sử dụng`);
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

  // =========================================================================
  // 6. DELETE /api/admin/maps/{mapId} - Xóa / Vô hiệu hóa bản đồ (Delete Map - Admin)
  // =========================================================================
  async deleteMap(mapId: number) {
    this.logger.log(`[MAP-DELETE] 🗑️ Yêu cầu xóa bản đồ ID: ${mapId}`);

    const existing = await this.prisma.maps.findUnique({
      where: { id: mapId },
    });

    if (!existing) {
      this.logger.warn(`[MAP-DELETE] ❌ Không tìm thấy bản đồ ID: ${mapId}`);
      throw new NotFoundException(`Không tìm thấy bản đồ với ID: ${mapId}`);
    }

    // Kiểm tra xem đã có trận đấu nào diễn ra trên map này chưa
    const matchCount = await this.prisma.matches.count({
      where: { map_id: mapId },
    });

    if (matchCount > 0) {
      // Đã có trận đấu -> Soft delete (Vô hiệu hóa) để giữ toàn vẹn lịch sử trận đấu
      const deactivated = await this.prisma.maps.update({
        where: { id: mapId },
        data: { is_active: false },
      });

      this.logger.log(
        `[MAP-DELETE] ⚠️ Bản đồ đã có ${matchCount} trận đấu. Đã chuyển trạng thái sang vô hiệu hóa (is_active: false)`,
      );

      return {
        message: `Bản đồ "${deactivated.name}" đã có ${matchCount} trận đấu diễn ra, nên đã được chuyển sang trạng thái vô hiệu hóa (is_active: false) để bảo toàn lịch sử dữ liệu`,
        map: deactivated,
      };
    }

    // Chưa có trận đấu nào -> Xóa vĩnh viễn
    await this.prisma.maps.delete({
      where: { id: mapId },
    });

    this.logger.log(`[MAP-DELETE] ✅ Đã xóa vĩnh viễn bản đồ ID: ${mapId}`);

    return {
      message: `Đã xóa vĩnh viễn bản đồ "${existing.name}" thành công`,
    };
  }
}
