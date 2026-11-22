import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CurrencyService {
  private readonly logger = new Logger('CurrencyService');

  constructor(private readonly prisma: PrismaService) {}

  // =========================================================================
  // Internal Service: Lấy số dư ví của người chơi (Tự tạo nếu chưa có)
  // =========================================================================
  async getBalance(userId: string) {
    this.logger.log(`[CURRENCY-BALANCE] 💰 Lấy số dư ví cho User ID: ${userId}`);

    // Kiểm tra user có tồn tại không
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { id: true, username: true, display_name: true },
    });

    if (!user) {
      this.logger.warn(`[CURRENCY-BALANCE] ❌ Không tìm thấy User ID: ${userId}`);
      throw new NotFoundException('Player not found');
    }

    let wallet = await this.prisma.wallets.findUnique({
      where: { user_id: userId },
    });

    if (!wallet) {
      this.logger.log(`[CURRENCY-BALANCE] 🆕 Khởi tạo ví tiền mới cho User: ${user.username}`);
      wallet = await this.prisma.wallets.create({
        data: {
          user_id: userId,
          coins: 0,
          gems: 0,
          updated_at: new Date(),
        },
      });
    }

    return {
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      coins: wallet.coins ?? 0,
      gems: wallet.gems ?? 0,
      updatedAt: wallet.updated_at,
    };
  }

  // =========================================================================
  // Internal Service: Kiểm tra xem người chơi có đủ tiền hay không
  // =========================================================================
  async hasEnough(
    userId: string,
    amount: number,
    currencyType: 'coins' | 'gems' = 'coins',
  ): Promise<boolean> {
    const wallet = await this.prisma.wallets.findUnique({
      where: { user_id: userId },
    });

    if (!wallet) return false;

    const currentBalance =
      currencyType === 'coins' ? wallet.coins ?? 0 : wallet.gems ?? 0;

    return currentBalance >= amount;
  }

  // =========================================================================
  // Internal Service: Cộng tiền vào ví (Add / Grant Currency)
  // =========================================================================
  async addCurrency(
    userId: string,
    amount: number,
    currencyType: 'coins' | 'gems' = 'coins',
    reason?: string,
  ) {
    this.logger.log(
      `[CURRENCY-ADD] ➕ Cộng ${amount} ${currencyType} cho User ${userId} (Lý do: "${reason || 'Không rõ'}")`,
    );

    if (amount <= 0) {
      throw new BadRequestException('Amount to add must be greater than 0');
    }

    // Đảm bảo user tồn tại
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { id: true, username: true },
    });

    if (!user) {
      throw new NotFoundException('Player not found');
    }

    const isCoins = currencyType === 'coins';

    const updatedWallet = await this.prisma.wallets.upsert({
      where: { user_id: userId },
      update: {
        ...(isCoins
          ? { coins: { increment: amount } }
          : { gems: { increment: amount } }),
        updated_at: new Date(),
      },
      create: {
        user_id: userId,
        coins: isCoins ? amount : 0,
        gems: isCoins ? 0 : amount,
        updated_at: new Date(),
      },
    });

    this.logger.log(
      `[CURRENCY-ADD] ✅ Cộng tiền thành công! Số dư mới: ${updatedWallet.coins} Coins, ${updatedWallet.gems} Gems`,
    );

    return {
      message: `Successfully added ${amount} ${currencyType}`,
      userId,
      amountAdded: amount,
      currencyType,
      reason: reason || null,
      wallet: {
        coins: updatedWallet.coins,
        gems: updatedWallet.gems,
        updatedAt: updatedWallet.updated_at,
      },
    };
  }

  // =========================================================================
  // Internal Service: Trừ tiền trong ví (Deduct Currency)
  // =========================================================================
  async deductCurrency(
    userId: string,
    amount: number,
    currencyType: 'coins' | 'gems' = 'coins',
    reason?: string,
  ) {
    this.logger.log(
      `[CURRENCY-DEDUCT] ➖ Yêu cầu trừ ${amount} ${currencyType} từ User ${userId} (Lý do: "${reason || 'Không rõ'}")`,
    );

    if (amount <= 0) {
      throw new BadRequestException('Amount to deduct must be greater than 0');
    }

    const wallet = await this.prisma.wallets.findUnique({
      where: { user_id: userId },
    });

    const isCoins = currencyType === 'coins';
    const currentBalance = isCoins ? wallet?.coins ?? 0 : wallet?.gems ?? 0;

    if (!wallet || currentBalance < amount) {
      this.logger.warn(
        `[CURRENCY-DEDUCT] ❌ Không đủ số dư ${currencyType}! Hiện có: ${currentBalance}, Yêu cầu: ${amount}`,
      );
      throw new BadRequestException(
        `Insufficient ${currencyType} balance to complete transaction (Current: ${currentBalance}, Required: ${amount})`,
      );
    }

    const updatedWallet = await this.prisma.wallets.update({
      where: { user_id: userId },
      data: {
        ...(isCoins
          ? { coins: { decrement: amount } }
          : { gems: { decrement: amount } }),
        updated_at: new Date(),
      },
    });

    this.logger.log(
      `[CURRENCY-DEDUCT] ✅ Trừ tiền thành công! Số dư còn lại: ${updatedWallet.coins} Coins, ${updatedWallet.gems} Gems`,
    );

    return {
      message: `Successfully deducted ${amount} ${currencyType}`,
      userId,
      amountDeducted: amount,
      currencyType,
      reason: reason || null,
      wallet: {
        coins: updatedWallet.coins,
        gems: updatedWallet.gems,
        updatedAt: updatedWallet.updated_at,
      },
    };
  }

  // =========================================================================
  // Internal Service: Chuyển tiền giữa 2 người chơi (Transfer Currency)
  // =========================================================================
  async transferCurrency(
    fromUserId: string,
    toUserId: string,
    amount: number,
    currencyType: 'coins' | 'gems' = 'coins',
  ) {
    this.logger.log(
      `[CURRENCY-TRANSFER] 🔄 Chuyển ${amount} ${currencyType} từ ${fromUserId} sang ${toUserId}`,
    );

    if (amount <= 0) {
      throw new BadRequestException('Transfer amount must be greater than 0');
    }

    if (fromUserId === toUserId) {
      throw new BadRequestException('Cannot transfer currency to yourself');
    }

    return this.prisma.$transaction(async (tx) => {
      const senderWallet = await tx.wallets.findUnique({
        where: { user_id: fromUserId },
      });

      const isCoins = currencyType === 'coins';
      const senderBalance = isCoins
        ? senderWallet?.coins ?? 0
        : senderWallet?.gems ?? 0;

      if (!senderWallet || senderBalance < amount) {
        throw new BadRequestException(
          `Sender has insufficient ${currencyType} (Current: ${senderBalance}, Required: ${amount})`,
        );
      }

      // Trừ người gửi
      const updatedSender = await tx.wallets.update({
        where: { user_id: fromUserId },
        data: {
          ...(isCoins
            ? { coins: { decrement: amount } }
            : { gems: { decrement: amount } }),
          updated_at: new Date(),
        },
      });

      // Cộng người nhận
      const updatedReceiver = await tx.wallets.upsert({
        where: { user_id: toUserId },
        update: {
          ...(isCoins
            ? { coins: { increment: amount } }
            : { gems: { increment: amount } }),
          updated_at: new Date(),
        },
        create: {
          user_id: toUserId,
          coins: isCoins ? amount : 0,
          gems: isCoins ? 0 : amount,
          updated_at: new Date(),
        },
      });

      return {
        message: `Successfully transferred ${amount} ${currencyType}`,
        fromUserId,
        toUserId,
        amount,
        senderNewBalance: isCoins ? updatedSender.coins : updatedSender.gems,
        receiverNewBalance: isCoins
          ? updatedReceiver.coins
          : updatedReceiver.gems,
      };
    });
  }
}
