import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger('AuthService');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  // 1. Đăng ký tài khoản
  async register(dto: RegisterDto) {
    this.logger.log(`[AUTH-REGISTER] 👉 Bắt đầu xử lý đăng ký cho username: "${dto.username}"`);

    // Kiểm tra username đã tồn tại chưa
    const existingUser = await this.prisma.users.findUnique({
      where: { username: dto.username },
    });

    if (existingUser) {
      this.logger.warn(`[AUTH-REGISTER] ❌ Thất bại: Username "${dto.username}" đã tồn tại!`);
      throw new ConflictException('Tên đăng nhập đã được sử dụng');
    }

    // Mã hóa mật khẩu
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(dto.password, saltRounds);

    // Đọc số tiền khởi tạo từ biến môi trường (.env)
    const startingCoins = Number(
      this.configService.get<number>('STARTING_COINS', 1000),
    );
    const startingGems = Number(
      this.configService.get<number>('STARTING_GEMS', 10),
    );

    // Tạo user và ví khởi tạo (wallet) trong 1 transaction
    const newUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.users.create({
        data: {
          username: dto.username,
          password_hash: passwordHash,
          display_name: dto.displayName || dto.username,
          role: 'user',
          status: 'Active',
        },
      });

      // Tạo ví khởi tạo cho người chơi từ cấu hình
      await tx.wallets.create({
        data: {
          user_id: user.id,
          coins: startingCoins,
          gems: startingGems,
        },
      });

      return user;
    });

    // Tạo JWT Tokens
    const tokens = await this.generateTokens(newUser.id, newUser.username, newUser.role || 'user');

    // Lưu Refresh Token vào Database
    await this.updateRefreshToken(newUser.id, tokens.refreshToken);

    this.logger.log(
      `[AUTH-REGISTER] ✅ Đăng ký thành công! User ID: ${newUser.id} | Display: "${newUser.display_name}" | Tặng 1000 Coins`,
    );

    return {
      message: 'Đăng ký tài khoản thành công',
      user: {
        id: newUser.id,
        username: newUser.username,
        displayName: newUser.display_name,
        role: newUser.role,
      },
      ...tokens,
    };
  }

  // 2. Đăng nhập tài khoản
  async login(dto: LoginDto) {
    this.logger.log(`[AUTH-LOGIN] 👉 Yêu cầu đăng nhập từ username: "${dto.username}"`);

    const user = await this.prisma.users.findUnique({
      where: { username: dto.username },
      include: { wallets: true },
    });

    if (!user) {
      this.logger.warn(`[AUTH-LOGIN] ❌ Đăng nhập thất bại: Username "${dto.username}" không tồn tại`);
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không chính xác');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      this.logger.warn(`[AUTH-LOGIN] 🚫 Tài khoản "${dto.username}" đang bị vô hiệu hóa (InActive)`);
      throw new UnauthorizedException('Tài khoản của bạn đã bị vô hiệu hóa (InActive)');
    }

    // So sánh mật khẩu
    const isPasswordValid = await bcrypt.compare(dto.password, user.password_hash);
    if (!isPasswordValid) {
      this.logger.warn(`[AUTH-LOGIN] ❌ Đăng nhập thất bại: Mật khẩu sai cho username "${dto.username}"`);
      throw new UnauthorizedException('Tên đăng nhập hoặc mật khẩu không chính xác');
    }

    // Sinh token mới
    const tokens = await this.generateTokens(user.id, user.username, user.role || 'user');
    await this.updateRefreshToken(user.id, tokens.refreshToken);

    this.logger.log(
      `[AUTH-LOGIN] ✅ Đăng nhập thành công! User: "${user.username}" | Role: [${user.role}] | Coins: ${user.wallets?.coins ?? 0}`,
    );

    return {
      message: 'Đăng nhập thành công',
      user: {
        id: user.id,
        username: user.username,
        displayName: user.display_name,
        role: user.role,
        wallets: user.wallets
          ? {
              coins: user.wallets.coins,
              gems: user.wallets.gems,
            }
          : null,
      },
      ...tokens,
    };
  }

  // 3. Làm mới token (Refresh Token)
  async refreshToken(dto: RefreshTokenDto) {
    this.logger.log(`[AUTH-REFRESH] 🔄 Đang xác thực Refresh Token...`);

    let payload: any;
    try {
      const refreshSecret = this.configService.get<string>(
        'JWT_REFRESH_SECRET',
        this.configService.get<string>(
          'JWT_SECRET',
          'your-refresh-secret-key-at-least-32-chars!!',
        ),
      );
      payload = await this.jwtService.verifyAsync(dto.refreshToken, {
        secret: refreshSecret,
      });
    } catch (error) {
      this.logger.warn(`[AUTH-REFRESH] ❌ Token không hợp lệ hoặc đã hết hạn`);
      throw new UnauthorizedException('Refresh Token không hợp lệ hoặc đã hết hạn');
    }

    const user = await this.prisma.users.findUnique({
      where: { id: payload.sub },
    });

    if (!user || (user.status && user.status.toLowerCase() === 'inactive')) {
      this.logger.warn(`[AUTH-REFRESH] ❌ User không tồn tại hoặc đã bị vô hiệu hóa (InActive): ID ${payload.sub}`);
      throw new UnauthorizedException('Tài khoản của bạn đã bị vô hiệu hóa (InActive)');
    }

    // Kiểm tra token có khớp với token đã lưu trong DB và còn hạn không
    if (user.refresh_token !== dto.refreshToken) {
      this.logger.warn(`[AUTH-REFRESH] ❌ Refresh Token không khớp trong DB của user: ${user.username}`);
      throw new UnauthorizedException('Refresh Token đã bị thu hồi hoặc đã được sử dụng');
    }

    if (user.refresh_token_expires_at && user.refresh_token_expires_at < new Date()) {
      this.logger.warn(`[AUTH-REFRESH] ❌ Refresh Token trong DB đã quá hạn`);
      throw new UnauthorizedException('Refresh Token đã hết hạn');
    }

    // Cấp cặp token mới
    const tokens = await this.generateTokens(user.id, user.username, user.role || 'user');
    await this.updateRefreshToken(user.id, tokens.refreshToken);

    this.logger.log(`[AUTH-REFRESH] ✅ Làm mới Token thành công cho User: "${user.username}"`);

    return {
      message: 'Làm mới token thành công',
      ...tokens,
    };
  }

  // 4. Đăng xuất
  async logout(userId: string) {
    this.logger.log(`[AUTH-LOGOUT] 🚪 Đang đăng xuất cho User ID: ${userId}`);

    await this.prisma.users.update({
      where: { id: userId },
      data: {
        refresh_token: null,
        refresh_token_expires_at: null,
      },
    });

    this.logger.log(`[AUTH-LOGOUT] ✅ Đã thu hồi Refresh Token và đăng xuất thành công cho User ID: ${userId}`);

    return {
      message: 'Đăng xuất thành công',
    };
  }

  // 5. Đổi mật khẩu
  async changePassword(userId: string, dto: ChangePasswordDto) {
    this.logger.log(`[AUTH-PASSWORD] 🔒 Bắt đầu đổi mật khẩu cho User ID: ${userId}`);

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
    });

    if (!user) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ User ID ${userId} không tồn tại`);
      throw new UnauthorizedException('Người dùng không tồn tại');
    }

    // 1. Kiểm tra xác nhận mật khẩu mới
    if (dto.newPassword !== dto.confirmNewPassword) {
      this.logger.warn(
        `[AUTH-PASSWORD] ❌ Mật khẩu mới và xác nhận mật khẩu không khớp cho User: "${user.username}"`,
      );
      throw new BadRequestException('Mật khẩu mới và xác nhận mật khẩu không khớp');
    }

    // 2. So sánh mật khẩu cũ
    const isOldPasswordValid = await bcrypt.compare(dto.oldPassword, user.password_hash);
    if (!isOldPasswordValid) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ Mật khẩu cũ không chính xác cho User: "${user.username}"`);
      throw new BadRequestException('Mật khẩu cũ không chính xác');
    }

    // Kiểm tra mật khẩu mới không được trùng mật khẩu cũ
    const isSamePassword = await bcrypt.compare(dto.newPassword, user.password_hash);
    if (isSamePassword) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ Mật khẩu mới trùng mật khẩu cũ`);
      throw new BadRequestException('Mật khẩu mới không được trùng với mật khẩu hiện tại');
    }

    // Mã hóa mật khẩu mới
    const newPasswordHash = await bcrypt.hash(dto.newPassword, 10);

    // Cập nhật mật khẩu mới và hủy refresh_token (đăng xuất khỏi các thiết bị khác)
    await this.prisma.users.update({
      where: { id: userId },
      data: {
        password_hash: newPasswordHash,
        refresh_token: null,
        refresh_token_expires_at: null,
        updated_at: new Date(),
      },
    });

    this.logger.log(`[AUTH-PASSWORD] ✅ Đổi mật khẩu thành công cho User: "${user.username}"! Đã thu hồi refresh token`);

    return {
      message: 'Đổi mật khẩu thành công, vui lòng đăng nhập lại trên các thiết bị khác',
    };
  }

  // Helper sinh accessToken và refreshToken
  private async generateTokens(userId: string, username: string, role: string) {
    const payload = { sub: userId, username, role };

    const accessExpiryMinutes =
      this.configService.get<number>('JWT_ACCESS_EXPIRY_MINUTES', 60);
    const refreshExpiryDays =
      this.configService.get<number>('JWT_REFRESH_EXPIRY_DAYS', 30);

    const accessSecret = this.configService.get<string>(
      'JWT_SECRET',
      'your-super-secret-key-at-least-32-chars!!',
    );
    const refreshSecret = this.configService.get<string>(
      'JWT_REFRESH_SECRET',
      'your-refresh-secret-key-at-least-32-chars!!',
    );

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: accessSecret,
        expiresIn: `${accessExpiryMinutes}m` as any,
      }),
      this.jwtService.signAsync(payload, {
        secret: refreshSecret,
        expiresIn: `${refreshExpiryDays}d` as any,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      expiresIn: Number(accessExpiryMinutes) * 60, // seconds
    };
  }

  // Helper lưu refresh token vào database
  private async updateRefreshToken(userId: string, refreshToken: string) {
    const refreshExpiryDays = Number(
      this.configService.get<number>('JWT_REFRESH_EXPIRY_DAYS', 30),
    );
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + refreshExpiryDays);

    await this.prisma.users.update({
      where: { id: userId },
      data: {
        refresh_token: refreshToken,
        refresh_token_expires_at: expiresAt,
        updated_at: new Date(),
      },
    });
  }
}
