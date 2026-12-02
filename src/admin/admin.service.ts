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
import { CreateGemPackageDto } from './dto/create-gem-package.dto';
import { UpdateGemPackageDto } from './dto/update-gem-package.dto';

@Injectable()
export class AdminService {
  private readonly logger = new Logger('AdminService');

  constructor(private readonly prisma: PrismaService) { }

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
      throw new NotFoundException('Player not found');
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
      throw new NotFoundException('Player not found');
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
      message: `User status successfully updated to "${dto.status}"`,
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
      throw new ConflictException(`Category with name "${cleanName}" already exists`);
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
      throw new NotFoundException('Category not found');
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
        throw new ConflictException(`Category name "${cleanName}" is already in use`);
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
      throw new ConflictException(`Item with name "${cleanName}" already exists in Shop`);
    }

    if (dto.categoryId) {
      const cat = await this.prisma.categories.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        this.logger.warn(`[ADMIN-ITEM] ❌ Không tìm thấy categoryId: "${dto.categoryId}"`);
        throw new NotFoundException(`Category not found`);
      }
    }

    const item = await this.prisma.items.create({
      data: {
        name: cleanName,
        category_id: dto.categoryId,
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
      throw new NotFoundException('Item not found');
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
        throw new ConflictException(`Item name "${cleanName}" is already in use`);
      }
    }

    if (dto.categoryId) {
      const cat = await this.prisma.categories.findUnique({
        where: { id: dto.categoryId },
      });
      if (!cat) {
        this.logger.warn(`[ADMIN-ITEM] ❌ Không tìm thấy categoryId: "${dto.categoryId}"`);
        throw new NotFoundException(`Category not found`);
      }
    }

    const updated = await this.prisma.items.update({
      where: { id: itemId },
      data: {
        ...(cleanName !== undefined && { name: cleanName }),
        ...(dto.categoryId !== undefined && { category_id: dto.categoryId }),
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
      throw new NotFoundException('Item not found');
    }

    const updated = await this.prisma.items.update({
      where: { id: itemId },
      data: { is_active: false },
    });

    this.logger.log(`[ADMIN-ITEM] ✅ Đã vô hiệu hóa bán vật phẩm: "${updated.name}"`);

    return {
      message: `Item "${updated.name}" disabled successfully`,
      item: updated,
    };
  }

  // 9. GET /api/admin/payments - Lịch sử giao dịch nạp tiền
  async getTransactions(page = 1, limit = 20, search?: string, status?: string) {
    this.logger.log(`[ADMIN-PAYMENTS] 💳 Lấy danh sách giao dịch nạp tiền (Page: ${page}, Limit: ${limit}, Search: "${search || ''}", Status: "${status || ''}")`);

    const skip = (page - 1) * limit;
    const where: any = {};

    if (status) {
      if (status === 'completed' || status === 'success') {
        where.status = { in: ['completed', 'PAID', 'success'] };
      } else if (status === 'pending') {
        where.status = 'pending';
      } else if (status === 'failed') {
        where.status = 'failed';
      } else if (status === 'cancelled' || status === 'canceled') {
        where.status = { in: ['cancelled', 'canceled'] };
      } else {
        where.status = status;
      }
    }

    if (search && search.trim()) {
      const s = search.trim();
      where.OR = [
        { gateway_transaction_id: { contains: s, mode: 'insensitive' } },
        { users: { username: { contains: s, mode: 'insensitive' } } },
        { users: { display_name: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const [total, payments] = await Promise.all([
      this.prisma.payments.count({ where }),
      this.prisma.payments.findMany({
        where,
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

  // 9b. GET /api/admin/purchases - Lịch sử mua vật phẩm Shop toàn hệ thống
  async getShopPurchases(
    page = 1,
    limit = 20,
    search?: string,
    currency?: string,
    userId?: string,
    sortBy = 'purchased_at',
    sortOrder: 'asc' | 'desc' = 'desc',
  ) {
    this.logger.log(
      `[ADMIN-PURCHASES] 🛍️ Lấy lịch sử mua Shop (Page: ${page}, Limit: ${limit}, Search: "${search || ''}", Currency: "${currency || ''}", UserId: "${userId || ''}", Sort: ${sortBy} ${sortOrder})`,
    );

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (safePage - 1) * safeLimit;
    const where: any = {};

    if (userId && userId.trim()) {
      where.user_id = userId.trim();
    }

    if (currency && currency !== 'all') {
      where.currency_used = { equals: currency.trim(), mode: 'insensitive' };
    }

    if (search && search.trim()) {
      const s = search.trim();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
      const orConditions: any[] = [
        { users: { username: { contains: s, mode: 'insensitive' } } },
        { users: { display_name: { contains: s, mode: 'insensitive' } } },
        { purchase_items: { some: { items: { name: { contains: s, mode: 'insensitive' } } } } },
      ];
      if (isUuid) {
        orConditions.push({ id: s });
        orConditions.push({ user_id: s });
      }
      where.OR = orConditions;
    }

    const dir: 'asc' | 'desc' = sortOrder === 'asc' ? 'asc' : 'desc';
    let orderBy: any = { purchased_at: dir };
    if (sortBy === 'user') {
      orderBy = [{ users: { username: dir } }, { purchased_at: 'desc' }];
    } else if (sortBy === 'total_price') {
      orderBy = [{ total_price: dir }, { purchased_at: 'desc' }];
    }

    const [total, purchases] = await Promise.all([
      this.prisma.purchases.count({ where }),
      this.prisma.purchases.findMany({
        where,
        skip,
        take: safeLimit,
        orderBy,
        include: {
          users: {
            select: {
              id: true,
              username: true,
              display_name: true,
              email: true,
            },
          },
          purchase_items: {
            include: {
              items: {
                include: {
                  categories: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    this.logger.log(`[ADMIN-PURCHASES] ✅ Tìm thấy ${purchases.length}/${total} đơn mua vật phẩm`);

    return {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
      data: purchases,
    };
  }

  // 10. GET /api/admin/matches - Lịch sử trận đấu
  async getMatchHistory(page = 1, limit = 20, search?: string, status?: string, order: 'desc' | 'asc' = 'desc') {
    this.logger.log(`[ADMIN-MATCHES] 🏆 Lấy lịch sử các trận đấu (Page: ${page}, Limit: ${limit}, Order: ${order})`);

    const skip = (page - 1) * limit;

    const where: any = {};

    if (status && status !== 'all') {
      where.status = status;
    }

    if (search && search.trim()) {
      const q = search.trim();
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q);
      const orConditions: any[] = [
        { session_id: { contains: q, mode: 'insensitive' } },
        { game_mode: { contains: q, mode: 'insensitive' } },
        { maps: { name: { contains: q, mode: 'insensitive' } } },
        { match_players: { some: { users: { username: { contains: q, mode: 'insensitive' } } } } },
        { match_players: { some: { users: { display_name: { contains: q, mode: 'insensitive' } } } } },
      ];
      if (isUuid) {
        orConditions.unshift({ id: { equals: q } });
      }
      where.OR = orConditions;
    }

    const sortDirection = order === 'asc' ? 'asc' : 'desc';

    const [total, matches] = await Promise.all([
      this.prisma.matches.count({ where }),
      this.prisma.matches.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { start_time: sortDirection },
          { end_time: sortDirection },
        ],
        include: {
          maps: true,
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

  // 11. GET /api/admin/analytics/overview - Thống kê tổng quan Doanh thu & Người dùng đăng nhập
  async getAnalyticsOverview() {
    this.logger.log(`[ADMIN-ANALYTICS] 📊 Đang tổng hợp dữ liệu thống kê doanh thu và người dùng (Ngày / Tháng / Năm)...`);

    const now = new Date();
    const currentYear = now.getFullYear();

    // Mốc 00:00:00 hôm nay
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

    // Mốc 00:00:00 ngày đầu tháng này
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);

    // Mốc 00:00:00 ngày đầu tháng trước
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    // Mốc đầu năm nay
    const startOfYear = new Date(currentYear, 0, 1, 0, 0, 0, 0);

    // 1. DOANH THU (Từ bảng payments với status = 'completed')
    const allCompletedPayments = await this.prisma.payments.findMany({
      where: { status: 'completed' },
      select: { amount: true, created_at: true },
      orderBy: { created_at: 'asc' },
    });

    const todayPayments = allCompletedPayments.filter(
      p => p.created_at && p.created_at >= startOfToday,
    );
    const monthPayments = allCompletedPayments.filter(
      p => p.created_at && p.created_at >= startOfMonth,
    );
    const lastMonthPayments = allCompletedPayments.filter(
      p => p.created_at && p.created_at >= startOfLastMonth && p.created_at <= endOfLastMonth,
    );

    const todayRevenue = todayPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    const monthRevenue = monthPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    const lastMonthRevenue = lastMonthPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    const totalRevenue = allCompletedPayments.reduce((sum, p) => sum + Number(p.amount), 0);
    const totalTransactions = allCompletedPayments.length;

    // Tỉ lệ tăng trưởng so với tháng trước (%)
    const growthPercent = lastMonthRevenue > 0
      ? Number((((monthRevenue - lastMonthRevenue) / lastMonthRevenue) * 100).toFixed(1))
      : (monthRevenue > 0 ? 100 : 0);

    // 2. NGƯỜI DÙNG & ĐĂNG NHẬP
    const [allLogs, totalUsers, newUsersToday, newUsersThisMonth] = await Promise.all([
      this.prisma.audit_logs.findMany({
        where: { action: 'USER_LOGIN' },
        select: { actor_id: true, created_at: true },
        orderBy: { created_at: 'asc' },
      }),
      this.prisma.users.count(),
      this.prisma.users.count({
        where: { created_at: { gte: startOfToday } },
      }),
      this.prisma.users.count({
        where: { created_at: { gte: startOfMonth } },
      }),
    ]);

    const todayLogs = allLogs.filter(l => l.created_at && l.created_at >= startOfToday);
    const monthLogs = allLogs.filter(l => l.created_at && l.created_at >= startOfMonth);

    const todayActiveUsers = new Set(todayLogs.map(l => l.actor_id).filter(Boolean)).size;
    const monthActiveUsers = new Set(monthLogs.map(l => l.actor_id).filter(Boolean)).size;

    // 3. THỐNG KÊ THEO NGÀY (14 ngày gần nhất)
    const dailyStats: any[] = [];
    const dayNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

    for (let i = 13; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
      const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

      const dRevenue = allCompletedPayments
        .filter(p => p.created_at && p.created_at >= dayStart && p.created_at <= dayEnd)
        .reduce((sum, p) => sum + Number(p.amount), 0);

      const dLogins = new Set(
        allLogs
          .filter(l => l.created_at && l.created_at >= dayStart && l.created_at <= dayEnd)
          .map(l => l.actor_id)
          .filter(Boolean),
      ).size;

      const dateStr = `${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`;

      dailyStats.push({
        label: `${dateStr} (${dayNames[d.getDay()]})`,
        shortLabel: dateStr,
        dayOfWeek: dayNames[d.getDay()],
        periodKey: d.toISOString().split('T')[0],
        revenue: dRevenue,
        logins: dLogins,
      });
    }

    // 4. THỐNG KÊ THEO THÁNG (12 tháng của năm hiện tại)
    const monthlyStats: any[] = [];
    for (let m = 0; m < 12; m++) {
      const mStart = new Date(currentYear, m, 1, 0, 0, 0, 0);
      const mEnd = new Date(currentYear, m + 1, 0, 23, 59, 59, 999);

      const mRevenue = allCompletedPayments
        .filter(p => p.created_at && p.created_at >= mStart && p.created_at <= mEnd)
        .reduce((sum, p) => sum + Number(p.amount), 0);

      const mLogins = new Set(
        allLogs
          .filter(l => l.created_at && l.created_at >= mStart && l.created_at <= mEnd)
          .map(l => l.actor_id)
          .filter(Boolean),
      ).size;

      monthlyStats.push({
        label: `Tháng ${m + 1}/${currentYear}`,
        shortLabel: `T${m + 1}`,
        periodKey: `${currentYear}-${(m + 1).toString().padStart(2, '0')}`,
        revenue: mRevenue,
        logins: mLogins,
      });
    }

    // 5. THỐNG KÊ THEO NĂM (3 năm gần nhất: 2 năm trước đến năm nay)
    const yearlyStats: any[] = [];
    const minYear = Math.min(
      currentYear - 2,
      allCompletedPayments.length > 0 && allCompletedPayments[0].created_at
        ? allCompletedPayments[0].created_at.getFullYear()
        : currentYear - 2,
    );

    for (let y = minYear; y <= currentYear; y++) {
      const yStart = new Date(y, 0, 1, 0, 0, 0, 0);
      const yEnd = new Date(y, 11, 31, 23, 59, 59, 999);

      const yRevenue = allCompletedPayments
        .filter(p => p.created_at && p.created_at >= yStart && p.created_at <= yEnd)
        .reduce((sum, p) => sum + Number(p.amount), 0);

      const yLogins = new Set(
        allLogs
          .filter(l => l.created_at && l.created_at >= yStart && l.created_at <= yEnd)
          .map(l => l.actor_id)
          .filter(Boolean),
      ).size;

      yearlyStats.push({
        label: `Năm ${y}`,
        shortLabel: `${y}`,
        periodKey: `${y}`,
        revenue: yRevenue,
        logins: yLogins,
      });
    }

    return {
      revenue: {
        today: todayRevenue,
        thisMonth: monthRevenue,
        lastMonth: lastMonthRevenue,
        total: totalRevenue,
        totalTransactions,
        growthPercent,
      },
      users: {
        todayActiveUsers, // DAU
        monthActiveUsers, // MAU
        totalUsers,
        newUsersToday,
        newUsersThisMonth,
      },
      currentYear,
      dailyStats,   // 14 ngày gần nhất
      monthlyStats, // 12 tháng năm nay
      yearlyStats,  // Theo năm
    };
  }

  async cleanupOldAuditLogs(daysToKeep = 60) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

    const deleted = await this.prisma.audit_logs.deleteMany({
      where: {
        created_at: { lt: cutoffDate },
      },
    });

    this.logger.log(`[ADMIN-CLEANUP] 🧹 Đã xóa ${deleted.count} dòng log cũ hơn ${daysToKeep} ngày`);
    return { deletedCount: deleted.count };
  }

  // =========================================================================
  // CRUD Quản lý gói nạp Gems (gem_packages)
  // =========================================================================
  async getGemPackages(search?: string, status?: string) {
    this.logger.log(`[ADMIN-GEM-PACKAGES] 💎 Lấy danh sách gói nạp (Search: "${search || ''}", Status: "${status || ''}")`);

    try {
      const where: any = {};
      if (status === 'active') {
        where.is_active = true;
      } else if (status === 'inactive') {
        where.is_active = false;
      }

      if (search && search.trim()) {
        where.name = { contains: search.trim(), mode: 'insensitive' };
      }

      const packages = await (this.prisma as any).gem_packages.findMany({
        where,
        orderBy: { amount_vnd: 'asc' },
      });

      return packages.map((p: any) => ({
        id: p.id,
        name: p.name,
        amount_vnd: p.amount_vnd,
        gem_amount: p.gem_amount,
        description: p.description || '',
        is_active: p.is_active,
        created_at: p.created_at,
        updated_at: p.updated_at,
      }));
    } catch (err: any) {
      this.logger.warn(`[ADMIN-GEM-PACKAGES] ⚠️ Lỗi truy vấn DB gói nạp: ${err?.message}`);
      return [];
    }
  }

  private ensureGemPackagesModel() {
    if (!(this.prisma as any).gem_packages) {
      throw new BadRequestException(
        'Prisma Client chưa nhận diện model gem_packages. Vui lòng tạm tắt server (Ctrl+C), chạy "npx prisma generate" (và "npx prisma db push"), rồi bật lại server.',
      );
    }
    return (this.prisma as any).gem_packages;
  }

  async createGemPackage(dto: CreateGemPackageDto) {
    this.logger.log(`[ADMIN-GEM-PACKAGES] ➕ Tạo gói nạp: "${dto.name}" - ${dto.amount_vnd}đ -> ${dto.gem_amount} gems`);
    const model = this.ensureGemPackagesModel();

    return model.create({
      data: {
        name: dto.name.trim(),
        amount_vnd: dto.amount_vnd,
        gem_amount: dto.gem_amount,
        description: dto.description?.trim() || null,
        is_active: dto.is_active ?? true,
      },
    });
  }

  async updateGemPackage(id: string, dto: UpdateGemPackageDto) {
    this.logger.log(`[ADMIN-GEM-PACKAGES] ✏️ Cập nhật gói nạp ID: ${id}`);
    const model = this.ensureGemPackagesModel();

    const existing = await model.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Gem package with ID ${id} not found`);
    }

    const data: any = { updated_at: new Date() };
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.amount_vnd !== undefined) data.amount_vnd = dto.amount_vnd;
    if (dto.gem_amount !== undefined) data.gem_amount = dto.gem_amount;
    if (dto.description !== undefined) data.description = dto.description?.trim() || null;
    if (dto.is_active !== undefined) data.is_active = dto.is_active;

    return model.update({
      where: { id },
      data,
    });
  }

  async deleteGemPackage(id: string) {
    this.logger.log(`[ADMIN-GEM-PACKAGES] 🗑️ Xóa gói nạp ID: ${id}`);
    const model = this.ensureGemPackagesModel();

    const existing = await model.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Gem package with ID ${id} not found`);
    }

    await model.delete({
      where: { id },
    });

    return { message: 'Gem package deleted successfully', id };
  }

  async toggleGemPackageStatus(id: string) {
    this.logger.log(`[ADMIN-GEM-PACKAGES] 🔄 Bật/tắt trạng thái gói nạp ID: ${id}`);
    const model = this.ensureGemPackagesModel();

    const existing = await model.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Gem package with ID ${id} not found`);
    }

    const updated = await model.update({
      where: { id },
      data: {
        is_active: !existing.is_active,
        updated_at: new Date(),
      },
    });

    return {
      message: `Gem package successfully ${updated.is_active ? 'activated' : 'hidden'}`,
      package: updated,
    };
  }
}
