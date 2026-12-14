import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class InventoryService {
  private readonly logger = new Logger('InventoryService');

  constructor(private readonly prisma: PrismaService) {}

  async getInventory(userId: string) {
    this.logger.log(`[INVENTORY] 🎒 Lấy danh sách kho đồ cho User ID: ${userId}`);

    const inventory = await this.prisma.user_inventory.findMany({
      where: { user_id: userId },
      orderBy: { acquired_at: 'desc' },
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
    });

    this.logger.log(`[INVENTORY] ✅ Người chơi sở hữu ${inventory.length} vật phẩm trong kho`);
    return inventory;
  }

  async getEquippedItems(userId: string) {
    this.logger.log(`[INVENTORY-EQUIPPED] 🛡️ Lấy danh sách trang bị đang mặc của User ID: ${userId}`);

    const equipped = await this.prisma.user_inventory.findMany({
      where: {
        user_id: userId,
        is_equipped: true,
      },
      orderBy: { acquired_at: 'desc' },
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
    });

    this.logger.log(`[INVENTORY-EQUIPPED] ✅ Người chơi đang trang bị ${equipped.length} món đồ`);
    return equipped;
  }

  async validateItemOwnership(userId: string, itemId: string): Promise<boolean> {
    this.logger.log(`[INVENTORY-VALIDATE] 🔍 Kiểm tra quyền sở hữu vật phẩm ${itemId} của User ID: ${userId}`);

    const item = await this.prisma.user_inventory.findFirst({
      where: {
        user_id: userId,
        OR: [{ item_id: itemId }, { id: itemId }],
      },
    });

    const isOwned = !!item;
    this.logger.log(
      `[INVENTORY-VALIDATE] ${isOwned ? '✅ Hợp lệ' : '❌ Không sở hữu'}: User ${userId} ${isOwned ? 'sở hữu' : 'không sở hữu'} ${itemId}`,
    );
    return isOwned;
  }

  async getInventoryByCategory(userId: string, categoryId: string) {
    this.logger.log(
      `[INVENTORY-CATEGORY] 🎒 Lọc kho đồ cho User ID: ${userId} theo Category ID: ${categoryId}`,
    );

    const inventory = await this.prisma.user_inventory.findMany({
      where: {
        user_id: userId,
        items: {
          category_id: categoryId,
        },
      },
      orderBy: { acquired_at: 'desc' },
      include: {
        items: {
          include: {
            categories: true,
          },
        },
      },
    });

    this.logger.log(
      `[INVENTORY-CATEGORY] ✅ Tìm thấy ${inventory.length} vật phẩm thuộc Category ${categoryId}`,
    );

    return inventory;
  }

  async equipItem(userId: string, itemId: string) {
    this.logger.log(`[INVENTORY-EQUIP] ⚔️ User ${userId} muốn trang bị vật phẩm: ${itemId}`);

    if (itemId && itemId.trim().toLowerCase() === 'reiny_default') {
      const equippedSkins = await this.prisma.user_inventory.findMany({
        where: {
          user_id: userId,
          is_equipped: true,
        },
        select: {
          id: true,
          items: {
            select: {
              name: true,
              categories: { select: { name: true } },
            },
          },
        },
      });

      const skinIdsToUnequip = equippedSkins
        .filter((rec) => {
          const name = rec.items?.name?.toLowerCase() || '';
          const catName = rec.items?.categories?.name?.toLowerCase() || '';
          return (
            name.startsWith('reiny_') ||
            catName.includes('character') ||
            catName.includes('skin') ||
            catName.includes('trang phục')
          );
        })
        .map((rec) => rec.id);

      await this.prisma.$transaction(
        async (tx) => {
          if (skinIdsToUnequip.length > 0) {
            await tx.user_inventory.updateMany({
              where: { id: { in: skinIdsToUnequip } },
              data: { is_equipped: false },
            });
          }

          await tx.users.update({
            where: { id: userId },
            data: { avatar: 'reiny_default' },
          });
        },
        { maxWait: 10000, timeout: 15000 },
      );

      this.logger.log(`[INVENTORY-EQUIP] ✅ User ${userId} đã chuyển về skin mặc định "reiny_default"`);

      return {
        message: 'Successfully equipped default skin "Reiny"',
        item: null,
        equippedSkin: 'reiny_default',
      };
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId);
    const inventoryItem = await this.prisma.user_inventory.findFirst({
      where: {
        user_id: userId,
        ...(isUuid
          ? { OR: [{ item_id: itemId }, { id: itemId }] }
          : { items: { name: itemId } }),
      },
      include: {
        items: {
          include: {
            categories: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!inventoryItem) {
      this.logger.warn(`[INVENTORY-EQUIP] ❌ User ${userId} không sở hữu vật phẩm: ${itemId}`);
      throw new NotFoundException('You do not own this item in your inventory!');
    }

    const categoryId = inventoryItem.items?.category_id;
    const catName = inventoryItem.items?.categories?.name?.toLowerCase() || '';
    const itemName = inventoryItem.items?.name || '';
    const isCharacterSkin =
      itemName.startsWith('reiny_') ||
      catName.includes('character') ||
      catName.includes('skin') ||
      catName.includes('trang phục');

    const equippedRecords = await this.prisma.user_inventory.findMany({
      where: {
        user_id: userId,
        is_equipped: true,
        id: { not: inventoryItem.id },
      },
      select: {
        id: true,
        items: {
          select: {
            category_id: true,
            name: true,
          },
        },
      },
    });

    const idsToUnequip = equippedRecords
      .filter((rec) => {
        if (categoryId && rec.items?.category_id === categoryId) return true;
        if (isCharacterSkin && (rec.items?.name?.startsWith('reiny_') || false)) return true;
        return false;
      })
      .map((rec) => rec.id);

    const result = await this.prisma.$transaction(
      async (tx) => {
        if (idsToUnequip.length > 0) {
          await tx.user_inventory.updateMany({
            where: { id: { in: idsToUnequip } },
            data: { is_equipped: false },
          });
        }

        const equipped = await tx.user_inventory.update({
          where: { id: inventoryItem.id },
          data: { is_equipped: true },
          include: {
            items: true,
          },
        });

        if (isCharacterSkin && equipped.items?.name) {
          await tx.users.update({
            where: { id: userId },
            data: { avatar: equipped.items.name },
          });
        }

        return equipped;
      },
      { maxWait: 10000, timeout: 15000 },
    );

    this.logger.log(`[INVENTORY-EQUIP] ✅ Đã trang bị thành công món: "${result.items?.name}"`);

    return {
      message: `Successfully equipped item "${result.items?.name}"`,
      item: result,
      equippedSkin: result.items?.name,
    };
  }

  async unequipItem(userId: string, itemId: string) {
    this.logger.log(`[INVENTORY-UNEQUIP] 🛡️ User ${userId} muốn tháo trang bị vật phẩm: ${itemId}`);

    const inventoryItem = await this.prisma.user_inventory.findFirst({
      where: {
        user_id: userId,
        OR: [{ item_id: itemId }, { id: itemId }],
      },
      include: {
        items: true,
      },
    });

    if (!inventoryItem) {
      this.logger.warn(`[INVENTORY-UNEQUIP] ❌ User ${userId} không sở hữu vật phẩm: ${itemId}`);
      throw new NotFoundException('You do not own this item in your inventory!');
    }

    if (!inventoryItem.is_equipped) {
      this.logger.log(`[INVENTORY-UNEQUIP] ℹ️ Vật phẩm "${inventoryItem.items?.name}" vốn chưa được trang bị`);
      return {
        message: 'This item is not currently equipped',
        item: inventoryItem,
      };
    }

    const unequipped = await this.prisma.user_inventory.update({
      where: { id: inventoryItem.id },
      data: { is_equipped: false },
      include: {
        items: true,
      },
    });

    this.logger.log(`[INVENTORY-UNEQUIP] ✅ Đã tháo trang bị món: "${unequipped.items?.name}"`);

    return {
      message: `Successfully unequipped item "${unequipped.items?.name}"`,
      item: unequipped,
    };
  }
}
