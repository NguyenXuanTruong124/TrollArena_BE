import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PurchaseItemDto } from './dto/purchase-item.dto';

@Injectable()
export class ShopService {
  private readonly logger = new Logger('ShopService');

  constructor(private readonly prisma: PrismaService) { }

  async getCategories(all = false) {
    this.logger.log(`[SHOP-CATEGORIES] 📁 Lấy danh sách danh mục vật phẩm (all: ${all})`);

    const where: any = {};
    if (!all) {
      where.is_active = true;
    }

    const categories = await this.prisma.categories.findMany({
      where,
      include: {
        _count: {
          select: { items: true },
        },
      },
      orderBy: { id: 'asc' },
    });

    const mapped = categories.map((c) => ({
      ...c,
      isActive: c.is_active ?? true,
      itemCount: c._count?.items ?? 0,
    }));

    this.logger.log(`[SHOP-CATEGORIES] ✅ Tìm thấy ${mapped.length} danh mục (all: ${all})`);
    return mapped;
  }

  async getItems(categoryId?: string, search?: string, page = 1, limit = 20, all = false) {
    this.logger.log(
      `[SHOP-ITEMS] 🛒 Xem danh sách vật phẩm (Category: ${categoryId || 'Tất cả'}, Search: "${search || ''}", all: ${all})`,
    );

    const skip = (page - 1) * limit;
    const where: any = {};
    if (!all) {
      where.is_active = true;
      where.OR = [
        { category_id: null },
        { categories: { is_active: true } },
      ];
    }

    if (categoryId) {
      where.category_id = categoryId;
    }

    if (search) {
      where.name = { contains: search, mode: 'insensitive' };
    }

    const [total, items] = await Promise.all([
      this.prisma.items.count({ where }),
      this.prisma.items.findMany({
        where,
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
        include: {
          categories: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
    ]);

    this.logger.log(`[SHOP-ITEMS] ✅ Trả về ${items.length}/${total} vật phẩm`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: items,
    };
  }

  async getItemDetail(itemId: string) {
    this.logger.log(`[SHOP-ITEM-DETAIL] 🔍 Xem chi tiết vật phẩm ID: ${itemId}`);

    const item = await this.prisma.items.findFirst({
      where: {
        id: itemId,
        is_active: true,
        OR: [
          { category_id: null },
          { categories: { is_active: true } },
        ],
      },
      include: {
        categories: true,
      },
    });

    if (!item) {
      this.logger.warn(`[SHOP-ITEM-DETAIL] ❌ Vật phẩm không tồn tại hoặc đã ngừng bán: ${itemId}`);
      throw new NotFoundException('Item not found or no longer available for purchase');
    }

    this.logger.log(`[SHOP-ITEM-DETAIL] ✅ Tìm thấy vật phẩm: "${item.name}"`);
    return item;
  }

  async purchaseItem(userId: string, dto: PurchaseItemDto) {
    this.logger.log(`[SHOP-PURCHASE] 💳 User ${userId} yêu cầu mua vật phẩm: ${dto.itemId}`);

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(dto.itemId);
    const item = await this.prisma.items.findFirst({
      where: {
        ...(isUuid ? { id: dto.itemId } : { name: dto.itemId }),
        is_active: true,
      },
      include: {
        categories: {
          select: {
            id: true,
            name: true,
            is_active: true,
          },
        },
      },
    });

    if (!item || (item.categories && item.categories.is_active === false)) {
      this.logger.warn(`[SHOP-PURCHASE] ❌ Vật phẩm không tồn tại, đã ngừng bán hoặc thuộc danh mục đang ẩn: ${dto.itemId}`);
      throw new NotFoundException('Item not found or no longer available for purchase');
    }

    const existingOwnership = await this.prisma.user_inventory.findUnique({
      where: {
        user_id_item_id: {
          user_id: userId,
          item_id: item.id,
        },
      },
    });

    if (existingOwnership) {
      this.logger.warn(`[SHOP-PURCHASE] ❌ User ${userId} đã sở hữu vật phẩm này rồi`);
      throw new BadRequestException('You already own this item in your inventory!');
    }

    let wallet = await this.prisma.wallets.findUnique({
      where: { user_id: userId },
    });

    if (!wallet) {
      wallet = await this.prisma.wallets.create({
        data: { user_id: userId, coins: 0, gems: 0 },
      });
    }

    const totalPrice = item.price || 0;
    const isCoins = (item.currency_type || 'coins').toLowerCase() === 'coins';

    if (isCoins) {
      if ((wallet.coins ?? 0) < totalPrice) {
        this.logger.warn(
          `[SHOP-PURCHASE] ❌ Không đủ Coins! Cần: ${totalPrice}, Hiện có: ${wallet.coins}`,
        );
        throw new BadRequestException(
          `Insufficient Coins balance! You need ${totalPrice} Coins but currently have ${wallet.coins ?? 0} Coins.`,
        );
      }
    } else {
      if ((wallet.gems ?? 0) < totalPrice) {
        this.logger.warn(
          `[SHOP-PURCHASE] ❌ Không đủ Gems! Cần: ${totalPrice}, Hiện có: ${wallet.gems}`,
        );
        throw new BadRequestException(
          `Insufficient Gems balance! You need ${totalPrice} Gems but currently have ${wallet.gems ?? 0} Gems.`,
        );
      }
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const updatedWallet = await tx.wallets.update({
        where: { user_id: userId },
        data: {
          ...(isCoins
            ? { coins: { decrement: totalPrice } }
            : { gems: { decrement: totalPrice } }),
          updated_at: new Date(),
        },
      });

      const purchase = await tx.purchases.create({
        data: {
          user_id: userId,
          total_price: totalPrice,
          currency_used: item.currency_type || 'coins',
          purchased_at: new Date(),
        },
      });

      await tx.purchase_items.create({
        data: {
          purchase_id: purchase.id,
          item_id: item.id,
          price_paid: item.price || 0,
          quantity: 1,
        },
      });

      const inventory = await tx.user_inventory.create({
        data: {
          user_id: userId,
          item_id: item.id,
          is_equipped: false,
          acquired_at: new Date(),
        },
      });

      return { purchase, updatedWallet, inventory };
    });

    this.logger.log(
      `[SHOP-PURCHASE] 🎉 Mua thành công vật phẩm "${item.name}"! Trừ ${totalPrice} ${item.currency_type}. Số dư mới: ${isCoins ? result.updatedWallet.coins : result.updatedWallet.gems}`,
    );

    return {
      message: `Successfully purchased item "${item.name}"`,
      purchasedItem: {
        id: item.id,
        name: item.name,
        pricePaid: totalPrice,
        currencyUsed: item.currency_type,
      },
      wallet: {
        coins: result.updatedWallet.coins,
        gems: result.updatedWallet.gems,
      },
    };
  }

  async getPurchaseHistory(userId: string, page = 1, limit = 20) {
    this.logger.log(`[SHOP-HISTORY] 📜 Xem lịch sử mua hàng cho User ID: ${userId}`);

    const skip = (page - 1) * limit;

    const [total, purchases] = await Promise.all([
      this.prisma.purchases.count({ where: { user_id: userId } }),
      this.prisma.purchases.findMany({
        where: { user_id: userId },
        skip,
        take: limit,
        orderBy: { purchased_at: 'desc' },
        include: {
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

    this.logger.log(`[SHOP-HISTORY] ✅ Tìm thấy ${purchases.length}/${total} đơn hàng`);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: purchases,
    };
  }
}
