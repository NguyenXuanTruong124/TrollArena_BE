import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  private readonly logger = new Logger('UsersService');

  constructor(private readonly prisma: PrismaService) {}

  // Helper: Lấy tên skin 3D đang trang bị của người chơi
  private async getUserEquippedSkin(userId: string): Promise<string> {
    const record = await this.prisma.user_inventory.findFirst({
      where: {
        user_id: userId,
        is_equipped: true,
        items: {
          OR: [
            { name: { startsWith: 'reiny_' } },
            { categories: { name: { contains: 'skin', mode: 'insensitive' } } },
          ],
        },
      },
      include: { items: true },
      orderBy: { acquired_at: 'desc' },
    });

    if (record?.items?.name) {
      return record.items.name;
    }

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { avatar: true },
    });

    if (user?.avatar && user.avatar.startsWith('reiny_')) {
      return user.avatar;
    }

    return 'reiny_default';
  }


  // 1. Get My Profile (Người chơi xem hồ sơ của chính mình)
  async getMyProfile(userId: string) {
    this.logger.log(`[USERS-ME] 👤 Lấy hồ sơ cá nhân cho User ID: ${userId}`);

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      include: {
        wallets: true,
      },
    });

    if (!user) {
      this.logger.warn(`[USERS-ME] ❌ Không tìm thấy user ID: ${userId}`);
      throw new NotFoundException('Không tìm thấy thông tin người dùng');
    }

    this.logger.log(
      `[USERS-ME] ✅ Trả về hồ sơ của: "${user.username}" | Coins: ${user.wallets?.coins ?? 0}`,
    );

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.display_name,
      avatar: (user as any).avatar || 'avatar_01',
      equippedSkin: await this.getUserEquippedSkin(userId),
      role: user.role,
      status: user.status,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      wallet: user.wallets
        ? {
            coins: user.wallets.coins ?? 0,
            gems: user.wallets.gems ?? 0,
            updatedAt: user.wallets.updated_at,
          }
        : { coins: 0, gems: 0, updatedAt: null },
      wallets: user.wallets
        ? {
            coins: user.wallets.coins ?? 0,
            gems: user.wallets.gems ?? 0,
            updatedAt: user.wallets.updated_at,
          }
        : { coins: 0, gems: 0, updatedAt: null },
    };
  }

  // 2. Get Player Profile (Admin tra cứu hồ sơ người chơi bằng userId)
  async getPlayerProfile(targetUserId: string, adminUser: any) {
    this.logger.log(
      `[ADMIN-USER-LOOKUP] 🔍 Admin "${adminUser.username}" đang tra cứu Profile ID: ${targetUserId}`,
    );

    const user = await this.prisma.users.findUnique({
      where: { id: targetUserId },
      include: {
        wallets: true,
      },
    });

    if (!user) {
      this.logger.warn(
        `[ADMIN-USER-LOOKUP] ❌ Không tìm thấy người chơi với ID: ${targetUserId}`,
      );
      throw new NotFoundException('Không tìm thấy người chơi với ID này');
    }

    this.logger.log(
      `[ADMIN-USER-LOOKUP] ✅ Tra cứu thành công người chơi: "${user.username}" (${user.role}) - Status: ${user.status}`,
    );

    return {
      id: user.id,
      username: user.username,
      email: user.email,
      displayName: user.display_name,
      avatar: (user as any).avatar || 'avatar_01',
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
        : { coins: 0, gems: 0, updatedAt: null },
    };
  }

  // 3. Update My Profile (Người chơi tự cập nhật hồ sơ của mình)
  async updateMyProfile(userId: string, dto: UpdateUserDto) {
    this.logger.log(`[USERS-UPDATE-ME] ✏️ Cập nhật hồ sơ cá nhân cho User ID: ${userId}`);

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
    });

    if (!user) {
      this.logger.warn(`[USERS-UPDATE-ME] ❌ Không tìm thấy user ID: ${userId}`);
      throw new NotFoundException('Không tìm thấy người dùng');
    }

    // Chuẩn hóa email nếu có cập nhật
    let normalizedEmail: string | undefined = undefined;
    if (dto.email !== undefined) {
      normalizedEmail = dto.email ? dto.email.trim().toLowerCase() : '';
      if (normalizedEmail) {
        const existingEmail = await this.prisma.users.findFirst({
          where: {
            email: normalizedEmail,
            NOT: { id: userId },
          },
        });

        if (existingEmail) {
          this.logger.warn(`[USERS-UPDATE-ME] ❌ Email "${normalizedEmail}" đã được sử dụng bởi user khác`);
          throw new ConflictException('Email này đã được sử dụng bởi tài khoản khác');
        }
      }
    }

    const updatedUser = await this.prisma.users.update({
      where: { id: userId },
      data: {
        ...(dto.displayName && { display_name: dto.displayName }),
        ...(dto.avatar && { avatar: dto.avatar }),
        ...(normalizedEmail !== undefined && { email: normalizedEmail || null }),
        updated_at: new Date(),
      },
      select: {
        id: true,
        username: true,
        email: true,
        display_name: true,
        avatar: true,
        role: true,
        status: true,
        updated_at: true,
        wallets: true,
      },
    });

    this.logger.log(
      `[USERS-UPDATE-ME] ✅ Cập nhật thành công cho User "${updatedUser.username}" | Avatar: "${(updatedUser as any).avatar}" | Email: "${updatedUser.email || 'N/A'}"`,
    );

    return {
      message: 'Cập nhật thông tin thành công',
      user: {
        id: updatedUser.id,
        username: updatedUser.username,
        email: updatedUser.email,
        displayName: updatedUser.display_name,
        avatar: (updatedUser as any).avatar || 'avatar_01',
        equippedSkin: await this.getUserEquippedSkin(userId),
        role: updatedUser.role,
        status: updatedUser.status,
        updatedAt: updatedUser.updated_at,
        wallet: updatedUser.wallets
          ? {
              coins: updatedUser.wallets.coins ?? 0,
              gems: updatedUser.wallets.gems ?? 0,
              updatedAt: updatedUser.wallets.updated_at,
            }
          : { coins: 0, gems: 0, updatedAt: null },
        wallets: updatedUser.wallets
          ? {
              coins: updatedUser.wallets.coins ?? 0,
              gems: updatedUser.wallets.gems ?? 0,
            }
          : { coins: 0, gems: 0 },
      },
    };
  }

  // 4. Update Profile by userId (Hỗ trợ Admin hoặc chỉnh sửa qua ID)
  async updateProfile(
    targetUserId: string,
    currentUser: any,
    dto: UpdateUserDto,
  ) {
    const isOwner = currentUser.userId === targetUserId;
    const isAdmin = currentUser.role?.toLowerCase() === 'admin';

    if (!isOwner && !isAdmin) {
      this.logger.warn(
        `[USERS-UPDATE] 🚫 Từ chối: User ${currentUser.userId} cố tình sửa thông tin của User ${targetUserId}`,
      );
      throw new ForbiddenException('Bạn chỉ có quyền cập nhật thông tin của chính mình');
    }

    return this.updateMyProfile(targetUserId, dto);
  }

  // 5. Get Player Wallet (Lấy số dư ví tiền của chính mình)
  async getMyWallet(userId: string) {
    this.logger.log(`[USERS-WALLET] 💰 Lấy số dư ví tiền cho User ID: ${userId}`);

    let wallet = await this.prisma.wallets.findUnique({
      where: { user_id: userId },
    });

    if (!wallet) {
      this.logger.warn(`[USERS-WALLET] ⚠️ Chưa có ví, tự tạo ví mới cho User ID: ${userId}`);
      wallet = await this.prisma.wallets.create({
        data: {
          user_id: userId,
          coins: 0,
          gems: 0,
        },
      });
    }

    this.logger.log(
      `[USERS-WALLET] ✅ Số dư ví của User ${userId}: ${wallet.coins} Coins | ${wallet.gems} Gems`,
    );

    return {
      userId: wallet.user_id,
      coins: wallet.coins,
      gems: wallet.gems,
      updatedAt: wallet.updated_at,
    };
  }
}
