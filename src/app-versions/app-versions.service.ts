import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAppVersionDto } from './dto/create-app-version.dto';
import { UpdateAppVersionDto } from './dto/update-app-version.dto';

@Injectable()
export class AppVersionsService {
  private readonly logger = new Logger('AppVersionsService');

  constructor(private readonly prisma: PrismaService) {}

  // =========================================================================
  // 1. POST /api/admin/app-versions - Tạo mới phiên bản ứng dụng
  // =========================================================================
  async create(dto: CreateAppVersionDto) {
    const platform = dto.platform || 'all';
    this.logger.log(
      `[VERSION-CREATE] 📦 Tạo phiên bản mới: ${dto.component} v${dto.versionCode} (${platform})`,
    );

    const existing = await this.prisma.app_versions.findFirst({
      where: {
        component: dto.component,
        platform: platform,
        version_code: dto.versionCode,
      },
    });

    if (existing) {
      this.logger.warn(
        `[VERSION-CREATE] ❌ Phiên bản ${dto.versionCode} của ${dto.component} (${platform}) đã tồn tại`,
      );
      throw new BadRequestException(
        `Phiên bản ${dto.versionCode} của ${dto.component} trên nền tảng ${platform} đã tồn tại trong hệ thống`,
      );
    }

    const version = await this.prisma.app_versions.create({
      data: {
        component: dto.component,
        platform: platform,
        version_code: dto.versionCode,
        is_mandatory_update: dto.isMandatoryUpdate ?? true,
        download_url: dto.downloadUrl,
        status: dto.status || 'active',
        release_notes: dto.releaseNotes,
        created_at: new Date(),
      },
    });

    this.logger.log(`[VERSION-CREATE] ✅ Tạo phiên bản thành công ID: ${version.id}`);
    return version;
  }

  // =========================================================================
  // 2. GET /api/admin/app-versions - Danh sách các phiên bản
  // =========================================================================
  async findAll(
    page = 1,
    limit = 20,
    component?: string,
    platform?: string,
    status?: string,
  ) {
    this.logger.log(
      `[VERSIONS-ADMIN] 📋 Lấy danh sách phiên bản (Page: ${page}, Component: "${component || ''}", Platform: "${platform || ''}", Status: "${status || ''}")`,
    );

    const skip = (page - 1) * limit;
    const where: any = {};

    if (component) {
      where.component = { equals: component, mode: 'insensitive' };
    }

    if (platform) {
      where.platform = { equals: platform, mode: 'insensitive' };
    }

    if (status) {
      where.status = { equals: status, mode: 'insensitive' };
    }

    const [total, versions] = await Promise.all([
      this.prisma.app_versions.count({ where }),
      this.prisma.app_versions.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
      }),
    ]);

    this.logger.log(`[VERSIONS-ADMIN] ✅ Tìm thấy ${versions.length}/${total} phiên bản`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: versions.map((v) => ({
        id: v.id,
        component: v.component,
        platform: v.platform,
        versionCode: v.version_code,
        isMandatoryUpdate: v.is_mandatory_update,
        downloadUrl: v.download_url,
        status: v.status,
        releaseNotes: v.release_notes,
        createdAt: v.created_at,
      })),
    };
  }

  // =========================================================================
  // 3. GET /api/admin/app-versions/{id} - Chi tiết phiên bản
  // =========================================================================
  async findOne(id: number) {
    this.logger.log(`[VERSION-DETAIL] 🔍 Xem chi tiết phiên bản ID: ${id}`);

    const version = await this.prisma.app_versions.findUnique({
      where: { id },
    });

    if (!version) {
      this.logger.warn(`[VERSION-DETAIL] ❌ Không tìm thấy phiên bản ID: ${id}`);
      throw new NotFoundException(`Không tìm thấy phiên bản với ID: ${id}`);
    }

    return {
      id: version.id,
      component: version.component,
      platform: version.platform,
      versionCode: version.version_code,
      isMandatoryUpdate: version.is_mandatory_update,
      downloadUrl: version.download_url,
      status: version.status,
      releaseNotes: version.release_notes,
      createdAt: version.created_at,
    };
  }

  // =========================================================================
  // 4. PATCH /api/admin/app-versions/{id} - Cập nhật phiên bản
  // =========================================================================
  async update(id: number, dto: UpdateAppVersionDto) {
    this.logger.log(`[VERSION-UPDATE] ✏️ Cập nhật phiên bản ID: ${id}`);

    const existing = await this.prisma.app_versions.findUnique({
      where: { id },
    });

    if (!existing) {
      this.logger.warn(`[VERSION-UPDATE] ❌ Không tìm thấy phiên bản ID: ${id}`);
      throw new NotFoundException(`Không tìm thấy phiên bản với ID: ${id}`);
    }

    const updated = await this.prisma.app_versions.update({
      where: { id },
      data: {
        ...(dto.component && { component: dto.component }),
        ...(dto.platform && { platform: dto.platform }),
        ...(dto.versionCode && { version_code: dto.versionCode }),
        ...(dto.isMandatoryUpdate !== undefined && {
          is_mandatory_update: dto.isMandatoryUpdate,
        }),
        ...(dto.downloadUrl !== undefined && { download_url: dto.downloadUrl }),
        ...(dto.status && { status: dto.status }),
        ...(dto.releaseNotes !== undefined && { release_notes: dto.releaseNotes }),
      },
    });

    this.logger.log(
      `[VERSION-UPDATE] ✅ Cập nhật phiên bản ${updated.component} v${updated.version_code} thành công`,
    );
    return updated;
  }

  // =========================================================================
  // 5. DELETE /api/admin/app-versions/{id} - Xóa phiên bản
  // =========================================================================
  async remove(id: number) {
    this.logger.log(`[VERSION-DELETE] 🗑️ Yêu cầu xóa phiên bản ID: ${id}`);

    const existing = await this.prisma.app_versions.findUnique({
      where: { id },
    });

    if (!existing) {
      this.logger.warn(`[VERSION-DELETE] ❌ Không tìm thấy phiên bản ID: ${id}`);
      throw new NotFoundException(`Không tìm thấy phiên bản với ID: ${id}`);
    }

    await this.prisma.app_versions.delete({
      where: { id },
    });

    this.logger.log(`[VERSION-DELETE] ✅ Đã xóa phiên bản ID: ${id}`);

    return {
      message: `Đã xóa phiên bản ${existing.component} v${existing.version_code} (${existing.platform}) thành công`,
    };
  }

  // =========================================================================
  // 6. GET /api/app-versions/check-update - Kiểm tra cập nhật cho Client Unity
  // =========================================================================
  async checkUpdate(
    component = 'client',
    platform = 'all',
    currentVersion?: string,
  ) {
    this.logger.log(
      `[VERSION-CHECK] 🔄 Client kiểm tra cập nhật (Component: ${component}, Platform: ${platform}, Current: ${currentVersion || 'None'})`,
    );

    // Lấy phiên bản active mới nhất
    const latest = await this.prisma.app_versions.findFirst({
      where: {
        component: { equals: component, mode: 'insensitive' },
        platform: { in: [platform, 'all'] },
        status: 'active',
      },
      orderBy: { created_at: 'desc' },
    });

    if (!latest) {
      return {
        hasUpdate: false,
        message: 'Hiện tại chưa có phiên bản cập nhật nào cho nền tảng này',
      };
    }

    const hasUpdate = currentVersion ? latest.version_code !== currentVersion : true;

    return {
      hasUpdate,
      currentVersion: currentVersion || null,
      latestVersion: latest.version_code,
      isMandatoryUpdate: latest.is_mandatory_update,
      downloadUrl: latest.download_url,
      releaseNotes: latest.release_notes,
    };
  }
}
