import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';

@Injectable()
export class AdminService {
  private readonly logger = new Logger('AdminService');

  constructor(private readonly prisma: PrismaService) {}

  // 1. GET /api/admin/users - Danh sách người chơi
  async getUsers(page = 1, limit = 20, search?: string, status?: string) {
    this.logger.log(
      `[ADMIN-USERS] 👥 Lấy danh sách người chơi (Page: ${page}, Limit: ${limit}, Search: "${search || ''}")`,
    );

    const skip = (page - 1) * limit;
    const where: any = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { username: { contains: search, mode: 'insensitive' } },
        { display_name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [total, users] = await Promise.all([
      this.prisma.users.count({ where }),
      this.prisma.users.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        select: {
          id: true,
          username: true,
          email: true,
          display_name: true,
          role: true,
          status: true,
          created_at: true,
          updated_at: true,
          wallets: {
            select: {
              coins: true,
              gems: true,
            },
          },
        },
      }),
    ]);

    this.logger.log(`[ADMIN-USERS] ✅ Tìm thấy ${users.length}/${total} người chơi`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: users,
    };
  }

  // 2. GET /api/admin/users/{userId} - Chi tiết hồ sơ người chơi
  async getUserProfile(userId: string) {
    this.logger.log(`[ADMIN-USER-DETAIL] 🔍 Tra cứu chi tiết người chơi ID: ${userId}`);

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: {
        wallets: true,
        _count: {
          select: {
            purchases: true,
            match_players: true,
            user_inventory: true,
          },
        },
      },
    });

    if (!user) {
      this.logger.warn(`[ADMIN-USER-DETAIL] ❌ Không tìm thấy user ID: ${userId}`);
      throw new NotFoundException('Không tìm thấy người chơi');
    }

    this.logger.log(`[ADMIN-USER-DETAIL] ✅ Tìm thấy user: "${user.username}"`);

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.display_name,
      role: user.role,
      status: user.status,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      wallet: user.wallets
        ? {
            coins: user.wallets.coins,
            gems: user.wallets.gems,
            updatedAt: user.wallets.updated_at,
          }
        : null,
      stats: {
        totalPurchases: user._count.purchases,
        totalMatches: user._count.match_players,
        inventoryItemCount: user._count.user_inventory,
      },
    };
  }

  // 3. PATCH /api/admin/users/{userId}/status - Cập nhật trạng thái (Active / Banned / Suspended)
  async updateUserStatus(userId: string, dto: UpdateUserStatusDto) {
    this.logger.log(
      `[ADMIN-USER-STATUS] ⚖️ Cập nhật trạng thái User ID: ${userId} -> "${dto.status}"`,
    );

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
    });

    if (!user) {
      this.logger.warn(`[ADMIN-USER-STATUS] ❌ Không tìm thấy user ID: ${userId}`);
      throw new NotFoundException('Không tìm thấy người chơi');
    }

    // Chuẩn hóa trạng thái thành 'Active' hoặc 'InActive'
    const normalizedStatus =
      dto.status.toLowerCase() === 'active' ? 'Active' : 'InActive';
    const isInactive = normalizedStatus === 'InActive';

    const updated = await this.prisma.users.update({
      where: { id: userId },
      data: {
        status: normalizedStatus,
        updated_at: new Date(),
        ...(isInactive && {
          refresh_token: null,
          refresh_token_expires_at: null,
        }),
      },
      select: {
        id: true,
        username: true,
        display_name: true,
        role: true,
        status: true,
        updated_at: true,
      },
    });

    this.logger.log(
      `[ADMIN-USER-STATUS] ✅ Đã đổi trạng thái user "${updated.username}" thành "${updated.status}"`,
    );

    return {
      message: `Cập nhật trạng thái người chơi thành "${dto.status}" thành công`,
      user: updated,
    };
  }

  // 4. POST /api/admin/categories - Tạo danh mục vật phẩm
  async createCategory(dto: CreateCategoryDto) {
    const cleanName = dto.name.trim();
    this.logger.log(`[ADMIN-CATEGORY] 📁 Tạo danh mục mới: "${cleanName}"`);

    // Kiểm tra tên danh mục đã tồn tại chưa (không phân biệt hoa/thường)
    const existing = await this.prisma.categories.findFirst({
      where: {
        name: { equals: cleanName, mode: 'insensitive' },
      },
    });

    if (existing) {
      this.logger.warn(`[ADMIN-CATEGORY] ❌ Trùng tên: Danh mục "${cleanName}" đã tồn tại!`);
      throw new ConflictException(`Danh mục với tên "${cleanName}" đã tồn tại`);
    }

    const category = await this.prisma.categories.create({
      data: {
        name: cleanName,
        description: dto.description,
        is_active: dto.isActive ?? true,
      },
    });

    this.logger.log(`[ADMIN-CATEGORY] ✅ Tạo danh mục thành công ID: ${category.id}`);
    return category;
  }

  // 5. PATCH /api/admin/categories/{categoryId} - Cập nhật danh mục
  async updateCategory(categoryId: string, dto: UpdateCategoryDto) {
    this.logger.log(`[ADMIN-CATEGORY] ✏️ Cập nhật danh mục ID: ${categoryId}`);

    const existing = await this.prisma.categories.findUnique({
      where: { id: categoryId },
    });

    if (!existing) {
      this.logger.warn(`[ADMIN-CATEGORY] ❌ Không tìm thấy danh mục ID: ${categoryId}`);
      throw new NotFoundException('Không tìm thấy danh mục');
    }

    let cleanName: string | undefined;
    if (dto.name !== undefined) {
      cleanName = dto.name.trim();
      // Kiểm tra tên mới có bị trùng với danh mục khác không
      const duplicate = await this.prisma.categories.findFirst({
        where: {
          name: { equals: cleanName, mode: 'insensitive' },
          id: { not: categoryId },
        },
      });

      if (duplicate) {
        this.logger.warn(`[ADMIN-CATEGORY] ❌ Trùng tên: Danh mục "${cleanName}" đã được sử dụng!`);
        throw new ConflictException(`Tên danh mục "${cleanName}" đã được sử dụng`);
      }
    }

    const updated = await this.prisma.categories.update({
      where: { id: categoryId },
      data: {
        ...(cleanName !== undefined && { name: cleanName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.isActive !== undefined && { is_active: dto.isActive }),
      },
    });

    this.logger.log(`[ADMIN-CATEGORY] ✅ Cập nhật danh mục ID: ${categoryId} thành công`);
    return updated;
  }

  // 6. POST /api/admin/items - Tạo vật phẩm mới trong Shop
  async createItem(dto: CreateItemDto) {
    const cleanName = dto.name.trim();
    this.logger.log(
      `[ADMIN-ITEM] 🎁 Tạo vật phẩm mới: "${cleanName}" | Giá: ${dto.price} ${dto.currencyType || 'coins'}`,
    );

    // Kiểm tra tên vật phẩm đã tồn tại chưa (không phân biệt hoa/thường)
    const existing = await this.prisma.items.findFirst({
      where: {
        name: { equals: cleanName, mode: 'insensitive' },
      },
    });

    if (existing) {
      this.logger.warn(`[ADMIN-ITEM] ❌ Trùng tên: Vật phẩm "${cleanName}" đã tồn tại trong Shop!`);
      throw new ConflictException(`Vật phẩm với tên "${cleanName}" đã tồn tại trong Shop`);
    }

    if (dto.categoryId) {
      const cat = await this.prisma.categories.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        this.logger.warn(`[ADMIN-ITEM] ❌ Không tìm thấy categoryId: "${dto.categoryId}"`);
        throw new NotFoundException(`Không tìm thấy categoryId (Danh mục không tồn tại)`);
      }
    }

    const item = await this.prisma.items.create({
      data: {
        name: cleanName,
        category_id: dto.categoryId,
        item_type: dto.itemType || 'weapon',
        price: dto.price,
        currency_type: dto.currencyType || 'coins',
        is_active: dto.isActive ?? true,
      },
    });

    this.logger.log(`[ADMIN-ITEM] ✅ Tạo vật phẩm thành công! UUID: ${item.id}`);
    return item;
  }

  // 7. PATCH /api/admin/items/{itemId} - Cập nhật thông tin vật phẩm
  async updateItem(itemId: string, dto: UpdateItemDto) {
    this.logger.log(`[ADMIN-ITEM] ✏️ Cập nhật vật phẩm ID: ${itemId}`);

    const existing = await this.prisma.items.findUnique({
      where: { id: itemId },
    });

    if (!existing) {
      this.logger.warn(`[ADMIN-ITEM] ❌ Không tìm thấy vật phẩm ID: ${itemId}`);
      throw new NotFoundException('Không tìm thấy vật phẩm');
    }

    let cleanName: string | undefined;
    if (dto.name !== undefined) {
      cleanName = dto.name.trim();
      // Kiểm tra tên mới có bị trùng với vật phẩm khác không
      const duplicate = await this.prisma.items.findFirst({
        where: {
          name: { equals: cleanName, mode: 'insensitive' },
          id: { not: itemId },
        },
      });

      if (duplicate) {
        this.logger.warn(`[ADMIN-ITEM] ❌ Trùng tên: Vật phẩm "${cleanName}" đã được sử dụng!`);
        throw new ConflictException(`Tên vật phẩm "${cleanName}" đã được sử dụng`);
      }
    }

    if (dto.categoryId) {
      const cat = await this.prisma.categories.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        this.logger.warn(`[ADMIN-ITEM] ❌ Không tìm thấy categoryId: "${dto.categoryId}"`);
        throw new NotFoundException(`Không tìm thấy categoryId (Danh mục không tồn tại)`);
      }
    }

    const updated = await this.prisma.items.update({
      where: { id: itemId },
      data: {
        ...(cleanName !== undefined && { name: cleanName }),
        ...(dto.categoryId !== undefined && { category_id: dto.categoryId }),
        ...(dto.itemType && { item_type: dto.itemType }),
        ...(dto.price !== undefined && { price: dto.price }),
        ...(dto.currencyType && { currency_type: dto.currencyType }),
        ...(dto.isActive !== undefined && { is_active: dto.isActive }),
      },
    });

    this.logger.log(`[ADMIN-ITEM] ✅ Cập nhật vật phẩm thành công: "${updated.name}"`);
    return updated;
  }

  // 8. DELETE /api/admin/items/{itemId} - Vô hiệu hóa vật phẩm (Disable Item)
  async disableItem(itemId: string) {
    this.logger.log(`[ADMIN-ITEM] 🚫 Vô hiệu hóa vật phẩm ID: ${itemId}`);

    const existing = await this.prisma.items.findUnique({
      where: { id: itemId },
    });

    if (!existing) {
      this.logger.warn(`[ADMIN-ITEM] ❌ Không tìm thấy vật phẩm ID: ${itemId}`);
      throw new NotFoundException('Không tìm thấy vật phẩm');
    }

    const updated = await this.prisma.items.update({
      where: { id: itemId },
      data: { is_active: false },
    });

    this.logger.log(`[ADMIN-ITEM] ✅ Đã vô hiệu hóa bán vật phẩm: "${updated.name}"`);

    return {
      message: `Đã vô hiệu hóa vật phẩm "${updated.name}" thành công`,
      item: updated,
    };
  }

  // 9. GET /api/admin/payments - Lịch sử giao dịch nạp tiền
  async getTransactions(page = 1, limit = 20) {
    this.logger.log(`[ADMIN-PAYMENTS] 💳 Lấy danh sách giao dịch nạp tiền (Page: ${page})`);

    const skip = (page - 1) * limit;

    const [total, payments] = await Promise.all([
      this.prisma.payments.count(),
      this.prisma.payments.findMany({
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          users: {
            select: {
              id: true,
              username: true,
              display_name: true,
            },
          },
        },
      }),
    ]);

    this.logger.log(`[ADMIN-PAYMENTS] ✅ Tìm thấy ${payments.length}/${total} giao dịch`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: payments,
    };
  }

  // 10. GET /api/admin/matches - Lịch sử trận đấu
  async getMatchHistory(page = 1, limit = 20) {
    this.logger.log(`[ADMIN-MATCHES] 🏆 Lấy lịch sử các trận đấu (Page: ${page})`);

    const skip = (page - 1) * limit;

    const [total, matches] = await Promise.all([
      this.prisma.matches.count(),
      this.prisma.matches.findMany({
        skip,
        take: limit,
        orderBy: { start_time: 'desc' },
        include: {
          maps: true,
          game_servers: true,
          match_players: {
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
      }),
    ]);

    this.logger.log(`[ADMIN-MATCHES] ✅ Tìm thấy ${matches.length}/${total} trận đấu`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: matches,
    };
  }
}
