import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { OtpService } from '../otp/otp.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger('AuthService');

  // In-memory cache lưu SSO tickets: ticket -> { userId, expiresAt }
  private readonly ssoTickets = new Map<string, { userId: string; expiresAt: number }>();

  private cleanExpiredSsoTickets() {
    const now = Date.now();
    for (const [ticket, data] of this.ssoTickets.entries()) {
      if (now > data.expiresAt) {
        this.ssoTickets.delete(ticket);
      }
    }
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly otpService: OtpService,
  ) {}

  // =========================================================================
  // 1. Đăng ký tài khoản (Bước 1: Lưu RAM tạm thời & Gửi OTP qua Email)
  // =========================================================================
  async register(dto: RegisterDto) {
    const normalizedUsername = dto.username.trim();
    const normalizedEmail = dto.email.trim().toLowerCase();

    this.logger.log(`[AUTH-REGISTER] 👉 Bắt đầu yêu cầu đăng ký cho username: "${normalizedUsername}" | Email: "${normalizedEmail}"`);

    // 1.1 Kiểm tra username đã tồn tại trong DB chưa
    const existingUser = await this.prisma.users.findUnique({
      where: { username: normalizedUsername },
    });

    if (existingUser) {
      this.logger.warn(`[AUTH-REGISTER] ❌ Thất bại: Username "${normalizedUsername}" đã tồn tại!`);
      throw new ConflictException('Tên đăng nhập đã được sử dụng');
    }

    // 1.2 Kiểm tra email đã tồn tại trong DB chưa
    const existingEmail = await this.prisma.users.findFirst({
      where: { email: normalizedEmail },
    });

    if (existingEmail) {
      this.logger.warn(`[AUTH-REGISTER] ❌ Thất bại: Email "${normalizedEmail}" đã được sử dụng!`);
      throw new ConflictException('Email này đã được sử dụng bởi tài khoản khác');
    }

    // 1.3 Mã hóa mật khẩu (salt 10)
    const passwordHash = await bcrypt.hash(dto.password, 10);

    // 1.4 Lưu vào bộ nhớ tạm RAM (In-Memory Map) và gửi OTP qua Email
    await this.otpService.saveRegisterOtp(normalizedEmail, {
      username: normalizedUsername,
      email: normalizedEmail,
      passwordHash,
      displayName: dto.displayName?.trim() || normalizedUsername,
      createdAt: new Date(),
    });

    this.logger.log(`[AUTH-REGISTER] 📧 Đã gửi mã OTP đăng ký tới email "${normalizedEmail}". Đang chờ xác thực.`);

    return {
      message: 'Mã xác thực OTP đã được gửi đến email của bạn. Vui lòng nhập mã OTP để hoàn tất đăng ký tài khoản (hiệu lực trong 5 phút)',
      email: normalizedEmail,
    };
  }

  // =========================================================================
  // 2. Xác thực OTP hoàn tất Đăng ký (Bước 2: Tạo User vào DB & Cấp Token)
  // =========================================================================
  async verifyOtp(dto: VerifyOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    this.logger.log(`[AUTH-VERIFY-OTP] 🔐 Xác thực mã OTP cho email: "${normalizedEmail}"`);

    // 2.1 Kiểm tra OTP và lấy dữ liệu user đang chờ trong RAM
    const pendingUser = this.otpService.verifyRegisterOtp(normalizedEmail, dto.otp);

    // 2.2 Đọc số tiền khởi tạo từ biến môi trường
    const startingCoins = Number(
      this.configService.get<number>('STARTING_COINS', 1000),
    );
    const startingGems = Number(
      this.configService.get<number>('STARTING_GEMS', 10),
    );

    // 2.3 Lưu User mới và tạo Ví tiền khởi tạo vào Database trong 1 Transaction
    const newUser = await this.prisma.$transaction(async (tx) => {
      // Kiểm tra lần cuối tránh trường hợp trùng lặp giữa thời gian chờ OTP
      const duplicateUser = await tx.users.findFirst({
        where: {
          OR: [
            { username: pendingUser.username },
            { email: pendingUser.email },
          ],
        },
      });

      if (duplicateUser) {
        throw new ConflictException('Tên đăng nhập hoặc email đã được kích hoạt trước đó');
      }

      const user = await tx.users.create({
        data: {
          username: pendingUser.username,
          password_hash: pendingUser.passwordHash,
          email: pendingUser.email,
          display_name: pendingUser.displayName,
          role: 'user',
          status: 'Active',
        },
      });

      // Tạo ví khởi tạo cho người chơi
      await tx.wallets.create({
        data: {
          user_id: user.id,
          coins: startingCoins,
          gems: startingGems,
        },
      });

      return user;
    });

    // 2.4 Tạo JWT Tokens và lưu refresh token
    const tokens = await this.generateTokens(newUser.id, newUser.username, newUser.role || 'user');
    await this.updateRefreshToken(newUser.id, tokens.refreshToken);

    this.logger.log(
      `[AUTH-VERIFY-OTP] 🎉 Kích hoạt tài khoản thành công! User ID: ${newUser.id} | Display: "${newUser.display_name}"`,
    );

    return {
      message: 'Xác thực OTP và kích hoạt tài khoản thành công!',
      user: {
        id: newUser.id,
        username: newUser.username,
        email: newUser.email,
        displayName: newUser.display_name,
        avatar: (newUser as any).avatar || 'avatar_01',
        equippedSkin: 'reiny_default',
        role: newUser.role,
      },
      ...tokens,
    };
  }

  // =========================================================================
  // 3. Gửi lại mã OTP (Resend OTP khi chưa nhận được hoặc OTP đã hết hạn)
  // =========================================================================
  async resendOtp(dto: ResendOtpDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    this.logger.log(`[AUTH-RESEND-OTP] 🔄 Yêu cầu gửi lại OTP cho email: ${normalizedEmail} (Type: ${dto.type})`);

    if (dto.type === 'register') {
      // Kiểm tra nếu tài khoản đã tồn tại và kích hoạt trong DB
      const userInDb = await this.prisma.users.findFirst({
        where: { email: normalizedEmail },
      });

      if (userInDb) {
        throw new BadRequestException('Email này đã được đăng ký và kích hoạt tài khoản thành công. Vui lòng đăng nhập');
      }

      return this.otpService.resendOtp(normalizedEmail, 'register');
    } else {
      // Luồng Quên mật khẩu: Kiểm tra email có trong DB không
      const user = await this.prisma.users.findFirst({
        where: { email: normalizedEmail },
      });

      if (!user) {
        this.logger.warn(`[AUTH-RESEND-OTP] ❌ Không tìm thấy user với email: ${normalizedEmail}`);
        throw new NotFoundException('Không tìm thấy tài khoản nào liên kết với địa chỉ email này');
      }

      if (user.status && user.status.toLowerCase() === 'inactive') {
        throw new BadRequestException('Tài khoản này đang bị vô hiệu hóa, không thể khôi phục mật khẩu');
      }

      return this.otpService.resendOtp(
        normalizedEmail,
        'reset_password',
        user.display_name || user.username,
      );
    }
  }

  // =========================================================================
  // 4. Quên mật khẩu: Yêu cầu gửi OTP khôi phục mật khẩu
  // =========================================================================
  async requestPasswordReset(dto: RequestPasswordResetDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    this.logger.log(`[AUTH-FORGOT-PW] 🔑 Yêu cầu đặt lại mật khẩu cho email: "${normalizedEmail}"`);

    const user = await this.prisma.users.findFirst({
      where: { email: normalizedEmail },
    });

    if (!user) {
      this.logger.warn(`[AUTH-FORGOT-PW] ❌ Không tìm thấy tài khoản liên kết với email: "${normalizedEmail}"`);
      throw new NotFoundException('Không tìm thấy tài khoản nào liên kết với địa chỉ email này');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      this.logger.warn(`[AUTH-FORGOT-PW] 🚫 Tài khoản "${user.username}" đang bị khóa`);
      throw new BadRequestException('Tài khoản này đang bị vô hiệu hóa, không thể đặt lại mật khẩu');
    }

    await this.otpService.savePasswordResetOtp(normalizedEmail, user.display_name || user.username);

    return {
      message: 'Mã xác thực OTP đã được gửi đến email của bạn. Vui lòng kiểm tra email để đặt lại mật khẩu',
      email: normalizedEmail,
    };
  }

  // =========================================================================
  // 5. Đặt lại mật khẩu mới bằng OTP
  // =========================================================================
  async resetPassword(dto: ResetPasswordDto) {
    const normalizedEmail = dto.email.trim().toLowerCase();
    this.logger.log(`[AUTH-RESET-PW] 🔄 Tiến hành đặt lại mật khẩu mới cho email: "${normalizedEmail}"`);

    // 5.1 Xác thực mã OTP
    this.otpService.verifyPasswordResetOtp(normalizedEmail, dto.otp);

    // 5.2 Tìm user trong DB
    const user = await this.prisma.users.findFirst({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');
    }

    // 5.3 Mã hóa mật khẩu mới
    const newPasswordHash = await bcrypt.hash(dto.newPassword, 10);

    // 5.4 Cập nhật vào DB và thu hồi refresh token (đăng xuất khỏi tất cả phiên cũ)
    await this.prisma.users.update({
      where: { id: user.id },
      data: {
        password_hash: newPasswordHash,
        refresh_token: null,
        refresh_token_expires_at: null,
        updated_at: new Date(),
      },
    });

    // 5.5 Xóa OTP sau khi đổi mật khẩu thành công
    this.otpService.clearPasswordResetOtp(normalizedEmail);

    this.logger.log(`[AUTH-RESET-PW] ✅ Đặt lại mật khẩu thành công cho User "${user.username}" (${user.email})`);

    return {
      message: 'Đặt lại mật khẩu thành công. Vui lòng sử dụng mật khẩu mới để đăng nhập',
    };
  }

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

  // =========================================================================
  // 6. Đăng nhập tài khoản (Bằng Username + Password)
  // =========================================================================
  async login(dto: LoginDto, ipAddress?: string) {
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
    await this.recordDailyLogin(user.id, ipAddress);

    const equippedSkin = await this.getUserEquippedSkin(user.id);

    this.logger.log(
      `[AUTH-LOGIN] ✅ Đăng nhập thành công! User: "${user.username}" | Role: [${user.role}] | Skin: [${equippedSkin}] | Coins: ${user.wallets?.coins ?? 0}`,
    );

    return {
      message: 'Đăng nhập thành công',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        displayName: user.display_name,
        avatar: (user as any).avatar || 'avatar_01',
        equippedSkin,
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

  // =========================================================================
  // 7. Làm mới token (Refresh Token)
  // =========================================================================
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

  // =========================================================================
  // 8. Đăng xuất
  // =========================================================================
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

  // =========================================================================
  // 9. Đổi mật khẩu (Khi đã đăng nhập)
  // =========================================================================
  async changePassword(userId: string, dto: ChangePasswordDto) {
    this.logger.log(`[AUTH-PASSWORD] 🔒 Bắt đầu đổi mật khẩu cho User ID: ${userId}`);

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
    });

    if (!user) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ User ID ${userId} không tồn tại`);
      throw new UnauthorizedException('Người dùng không tồn tại');
    }

    if (dto.newPassword !== dto.confirmNewPassword) {
      this.logger.warn(
        `[AUTH-PASSWORD] ❌ Mật khẩu mới và xác nhận mật khẩu không khớp cho User: "${user.username}"`,
      );
      throw new BadRequestException('Mật khẩu mới và xác nhận mật khẩu không khớp');
    }

    const isOldPasswordValid = await bcrypt.compare(dto.oldPassword, user.password_hash);
    if (!isOldPasswordValid) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ Mật khẩu cũ không chính xác cho User: "${user.username}"`);
      throw new BadRequestException('Mật khẩu cũ không chính xác');
    }

    const isSamePassword = await bcrypt.compare(dto.newPassword, user.password_hash);
    if (isSamePassword) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ Mật khẩu mới trùng mật khẩu cũ`);
      throw new BadRequestException('Mật khẩu mới không được trùng với mật khẩu hiện tại');
    }

    const newPasswordHash = await bcrypt.hash(dto.newPassword, 10);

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

  
  // =========================================================================
  // 9. Tạo mã vé SSO đăng nhập nhanh từ Game (Hạn 60s, dùng 1 lần)
  // =========================================================================
  async createSsoTicket(userId: string) {
    this.cleanExpiredSsoTickets();

    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { id: true, username: true, status: true },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      throw new UnauthorizedException('Tài khoản đã bị vô hiệu hóa');
    }

    const ticket = crypto.randomUUID();
    const expiresInSeconds = 60; // 60 giây
    const expiresAt = Date.now() + expiresInSeconds * 1000;

    this.ssoTickets.set(ticket, {
      userId: user.id,
      expiresAt,
    });

    this.logger.log(
      `[AUTH-SSO] 🎫 Đã tạo SSO ticket cho User "${user.username}" (Hạn 60s)`,
    );

    return {
      ticket,
      expiresIn: expiresInSeconds,
    };
  }

  // =========================================================================
  // 10. Đăng nhập bằng mã vé SSO (Dành cho Web Frontend)
  // =========================================================================
  async loginWithSsoTicket(ticket: string, ipAddress?: string) {
    this.cleanExpiredSsoTickets();

    const ticketData = this.ssoTickets.get(ticket);
    if (!ticketData) {
      this.logger.warn(`[AUTH-SSO] ❌ Ticket không hợp lệ hoặc không tồn tại`);
      throw new UnauthorizedException('Mã vé SSO không hợp lệ hoặc đã được sử dụng');
    }

    if (Date.now() > ticketData.expiresAt) {
      this.ssoTickets.delete(ticket);
      this.logger.warn(`[AUTH-SSO] ❌ Ticket đã hết hạn`);
      throw new UnauthorizedException('Mã vé SSO đã hết hạn (chỉ có hiệu lực trong 60 giây)');
    }

    // Xóa ticket ngay lập tức (Single Use)
    this.ssoTickets.delete(ticket);

    const user = await this.prisma.users.findUnique({
      where: { id: ticketData.userId },
      include: { wallets: true },
    });

    if (!user) {
      throw new NotFoundException('Không tìm thấy tài khoản người dùng');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      throw new UnauthorizedException('Tài khoản đã bị vô hiệu hóa');
    }

    // Sinh token mới (hạn 30 phút theo yêu cầu)
    const tokens = await this.generateTokens(user.id, user.username, user.role || 'user');
    await this.updateRefreshToken(user.id, tokens.refreshToken);

    this.logger.log(
      `[AUTH-SSO] ✅ Đăng nhập SSO thành công qua Web cho User "${user.username}"`,
    );

    const equippedSkin = await this.getUserEquippedSkin(user.id);

    return {
      message: 'Đăng nhập SSO thành công',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        displayName: user.display_name,
        avatar: (user as any).avatar || 'avatar_01',
        equippedSkin,
        role: user.role,
        wallets: user.wallets
          ? {
              coins: user.wallets.coins ?? 0,
              gems: user.wallets.gems ?? 0,
            }
          : { coins: 0, gems: 0 },
        wallet: user.wallets
          ? {
              coins: user.wallets.coins ?? 0,
              gems: user.wallets.gems ?? 0,
            }
          : { coins: 0, gems: 0 },
      },
      ...tokens,
    };
  }

  // =========================================================================
  // Helper: Sinh accessToken và refreshToken
  // =========================================================================
  private async generateTokens(userId: string, username: string, role: string) {
    const payload = { sub: userId, username, role };

    const accessExpiryMinutes =
      this.configService.get<number>('JWT_ACCESS_EXPIRY_MINUTES', 30);
    const refreshExpiryMinutes =
      this.configService.get<number>('JWT_REFRESH_EXPIRY_MINUTES', 4320); // Mặc định 3 ngày (3 * 24 * 60 = 4320 phút)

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
        expiresIn: `${refreshExpiryMinutes}m` as any,
      }),
    ]);

    return {
      accessToken,
      refreshToken,
      expiresIn: Number(accessExpiryMinutes) * 60,
    };
  }

  // =========================================================================
  // Helper: Lưu refresh token vào database
  // =========================================================================
  private async updateRefreshToken(userId: string, refreshToken: string) {
    const refreshExpiryMinutes = Number(
      this.configService.get<number>('JWT_REFRESH_EXPIRY_MINUTES', 30),
    );
    const expiresAt = new Date(Date.now() + refreshExpiryMinutes * 60 * 1000);

    await this.prisma.users.update({
      where: { id: userId },
      data: {
        refresh_token: refreshToken,
        refresh_token_expires_at: expiresAt,
        updated_at: new Date(),
      },
    });
  }

  // Helper: Ghi nhận đăng nhập hàng ngày (Mỗi user chỉ lưu 1 lần / ngày để tránh bloat data)
  private async recordDailyLogin(userId: string, ipAddress?: string) {
    try {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const existingLog = await this.prisma.audit_logs.findFirst({
        where: {
          actor_id: userId,
          action: 'USER_LOGIN',
          created_at: { gte: startOfDay },
        },
        select: { id: true },
      });
      if (!existingLog) {
        await this.prisma.audit_logs.create({
          data: {
            actor_id: userId,
            action: 'USER_LOGIN',
            entity_type: 'users',
            entity_id: userId,
            ip_address: ipAddress || null,
          },
        });
        this.logger.log(`[AUTH-LOGIN] 📝 Đã ghi nhận DAU login hôm nay cho User ID: ${userId}`);
      }
    } catch (err: any) {
      this.logger.warn(`[AUTH-LOGIN] ⚠️ Không thể ghi log đăng nhập: ${err?.message || err}`);
    }
  }
}
