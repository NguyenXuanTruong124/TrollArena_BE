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
      throw new ConflictException('Username is already taken');
    }

    // 1.2 Kiểm tra email đã tồn tại trong DB chưa
    const existingEmail = await this.prisma.users.findFirst({
      where: { email: normalizedEmail },
    });

    if (existingEmail) {
      this.logger.warn(`[AUTH-REGISTER] ❌ Thất bại: Email "${normalizedEmail}" đã được sử dụng!`);
      throw new ConflictException('This email is already in use by another account');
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
      message: 'OTP verification code has been sent to your email. Please enter the OTP to complete registration (valid for 5 minutes)',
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
        throw new ConflictException('Username or email has already been activated');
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
    const initialTokenVersion = 1;
    const tokens = await this.generateTokens(
      newUser.id,
      newUser.username,
      newUser.role || 'user',
      initialTokenVersion,
    );
    await this.updateRefreshToken(newUser.id, tokens.refreshToken, initialTokenVersion);

    this.logger.log(
      `[AUTH-VERIFY-OTP] 🎉 Kích hoạt tài khoản thành công! User ID: ${newUser.id} | Display: "${newUser.display_name}"`,
    );

    return {
      message: 'OTP verified and account activated successfully!',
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
        throw new BadRequestException('This email is already registered and activated. Please log in');
      }

      return this.otpService.resendOtp(normalizedEmail, 'register');
    } else {
      // Luồng Quên mật khẩu: Kiểm tra email có trong DB không
      const user = await this.prisma.users.findFirst({
        where: { email: normalizedEmail },
      });

      if (!user) {
        this.logger.warn(`[AUTH-RESEND-OTP] ❌ Không tìm thấy user với email: ${normalizedEmail}`);
        throw new NotFoundException('No account found associated with this email address');
      }

      if (user.status && user.status.toLowerCase() === 'inactive') {
        throw new BadRequestException('This account is currently deactivated, cannot reset password');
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
      throw new NotFoundException('No account found associated with this email address');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      this.logger.warn(`[AUTH-FORGOT-PW] 🚫 Tài khoản "${user.username}" đang bị khóa`);
      throw new BadRequestException('This account is currently deactivated, cannot reset password');
    }

    await this.otpService.savePasswordResetOtp(normalizedEmail, user.display_name || user.username);

    return {
      message: 'OTP verification code has been sent to your email. Please check your email to reset password',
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
      throw new NotFoundException('User account not found');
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
      message: 'Password reset successfully. Please log in with your new password',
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
      throw new UnauthorizedException('Incorrect username or password');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      this.logger.warn(`[AUTH-LOGIN] 🚫 Tài khoản "${dto.username}" đang bị vô hiệu hóa (InActive)`);
      throw new UnauthorizedException('Your account has been deactivated (InActive)');
    }

    // So sánh mật khẩu
    const isPasswordValid = await bcrypt.compare(dto.password, user.password_hash);
    if (!isPasswordValid) {
      this.logger.warn(`[AUTH-LOGIN] ❌ Đăng nhập thất bại: Mật khẩu sai cho username "${dto.username}"`);
      throw new UnauthorizedException('Incorrect username or password');
    }

    const clientType = dto.clientType || 'game';
    const isGameClient = clientType === 'game';

    // 1. Kiểm tra nếu tài khoản đang trong trận đấu (chỉ áp dụng chặn khi mở Game Client)
    if (isGameClient && user.is_in_match) {
      // Đọc thời gian timeout từ file .env (mặc định 10 phút nếu không cấu hình)
      const timeoutMinutes = parseInt(this.configService.get<string>('MATCH_TIMEOUT_MINUTES') || '10', 10);
      const maxMatchDurationMs = timeoutMinutes * 60 * 1000;
      const now = Date.now();
      const startedAt = user.match_started_at ? new Date(user.match_started_at).getTime() : 0;

      // Nếu không có thời gian bắt đầu (dữ liệu cũ bị kẹt) hoặc đã quá timeout -> Tự động giải phóng
      if (!user.match_started_at || (now - startedAt > maxMatchDurationMs)) {
        this.logger.warn(
          `[AUTH-LOGIN] 🔓 Giải phóng cờ is_in_match bị kẹt cho user "${dto.username}" (Started: ${user.match_started_at ?? 'N/A'}, Timeout: ${timeoutMinutes}m).`,
        );
        await this.prisma.users.update({
          where: { id: user.id },
          data: {
            is_in_match: false,
            match_started_at: null,
          },
        });
      } else {
        this.logger.warn(
          `[AUTH-LOGIN] 🚫 Chặn đăng nhập: User "${dto.username}" đang trong trận đấu`,
        );
        throw new ConflictException(
          'Account is currently in a match. Please wait until the match ends!',
        );
      }
    }

    // 2. Tăng token_version CHỈ KHI là Game Client để vô hiệu hóa game client trước đó (Web không đá Game và Game không đá Web)
    const currentTokenVersion = user.token_version ?? 1;
    const newTokenVersion = isGameClient ? currentTokenVersion + 1 : currentTokenVersion;

    // Sinh token mới kèm tokenVersion và clientType
    const tokens = await this.generateTokens(
      user.id,
      user.username,
      user.role || 'user',
      newTokenVersion,
      clientType,
    );

    if (isGameClient) {
      await this.updateRefreshToken(user.id, tokens.refreshToken, newTokenVersion);
    }
    await this.recordDailyLogin(user.id, ipAddress);

    const equippedSkin = await this.getUserEquippedSkin(user.id);

    this.logger.log(
      `[AUTH-LOGIN] ✅ Đăng nhập thành công! User: "${user.username}" | Platform: [${clientType}] | Role: [${user.role}] | Skin: [${equippedSkin}] | Coins: ${user.wallets?.coins ?? 0}`,
    );

    return {
      message: 'Login successful',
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
      throw new UnauthorizedException('Invalid or expired Refresh Token');
    }

    const user = await this.prisma.users.findUnique({
      where: { id: payload.sub },
    });

    if (!user || (user.status && user.status.toLowerCase() === 'inactive')) {
      this.logger.warn(`[AUTH-REFRESH] ❌ User không tồn tại hoặc đã bị vô hiệu hóa (InActive): ID ${payload.sub}`);
      throw new UnauthorizedException('Your account has been deactivated (InActive)');
    }

    const clientType = payload.clientType || 'game';
    const isGameClient = clientType === 'game';

    if (isGameClient) {
      if (user.refresh_token !== dto.refreshToken) {
        this.logger.warn(`[AUTH-REFRESH] ❌ Refresh Token không khớp trong DB của user: ${user.username}`);
        throw new UnauthorizedException('Refresh Token has been revoked or already used');
      }

      if (payload.tokenVersion !== undefined && payload.tokenVersion !== user.token_version) {
        this.logger.warn(
          `[AUTH-REFRESH] ❌ Phiên đăng nhập đã bị thay thế bởi thiết bị khác (Token version: ${payload.tokenVersion} vs DB: ${user.token_version}) cho user: ${user.username}`,
        );
        throw new UnauthorizedException('SESSION_TERMINATED: Logged in from another device');
      }

      if (user.refresh_token_expires_at && user.refresh_token_expires_at < new Date()) {
        this.logger.warn(`[AUTH-REFRESH] ❌ Refresh Token trong DB đã quá hạn`);
        throw new UnauthorizedException('Refresh Token has expired');
      }
    }

    // Cấp cặp token mới giữ nguyên token_version hiện tại và clientType
    const currentTokenVersion = user.token_version ?? 1;
    const tokens = await this.generateTokens(
      user.id,
      user.username,
      user.role || 'user',
      currentTokenVersion,
      clientType,
    );

    if (isGameClient) {
      await this.updateRefreshToken(user.id, tokens.refreshToken, currentTokenVersion);
    }

    this.logger.log(`[AUTH-REFRESH] ✅ Làm mới Token thành công cho User: "${user.username}" (Platform: ${clientType})`);

    return {
      message: 'Token refreshed successfully',
      ...tokens,
    };
  }

  // =========================================================================
  // 8. Đăng xuất
  // =========================================================================
  async logout(userId: string, clientType: string = 'game') {
    this.logger.log(
      `[AUTH-LOGOUT] 🚪 Đang đăng xuất cho User ID: ${userId} (Platform: ${clientType})`,
    );

    // Nếu đăng xuất từ Web (nạp tiền / portal):
    // Chỉ đóng phiên trên Web, giữ nguyên token_version và refresh_token của Game Client
    if (clientType === 'web') {
      this.logger.log(
        `[AUTH-LOGOUT] ✅ Đăng xuất Web thành công cho User ID: ${userId} (Giữ nguyên phiên Game Client)`,
      );
      return {
        message: 'Web logout successful',
      };
    }

    // Nếu đăng xuất từ Game Client: Thu hồi refresh_token và tăng token_version
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { token_version: true },
    });

    await this.prisma.users.update({
      where: { id: userId },
      data: {
        refresh_token: null,
        refresh_token_expires_at: null,
        token_version: (user?.token_version ?? 0) + 1,
      },
    });

    this.logger.log(
      `[AUTH-LOGOUT] ✅ Đã thu hồi Refresh Token và vô hiệu hóa access token Game cho User ID: ${userId}`,
    );

    return {
      message: 'Logout successful',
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
      throw new UnauthorizedException('User not found');
    }

    if (dto.newPassword !== dto.confirmNewPassword) {
      this.logger.warn(
        `[AUTH-PASSWORD] ❌ Mật khẩu mới và xác nhận mật khẩu không khớp cho User: "${user.username}"`,
      );
      throw new BadRequestException('New password and confirmation do not match');
    }

    const isOldPasswordValid = await bcrypt.compare(dto.oldPassword, user.password_hash);
    if (!isOldPasswordValid) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ Mật khẩu cũ không chính xác cho User: "${user.username}"`);
      throw new BadRequestException('Incorrect old password');
    }

    const isSamePassword = await bcrypt.compare(dto.newPassword, user.password_hash);
    if (isSamePassword) {
      this.logger.warn(`[AUTH-PASSWORD] ❌ Mật khẩu mới trùng mật khẩu cũ`);
      throw new BadRequestException('New password cannot be identical to current password');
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
      message: 'Password changed successfully, please log in again on other devices',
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
      throw new NotFoundException('User account not found');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      throw new UnauthorizedException('Account has been deactivated');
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
      throw new UnauthorizedException('Invalid or already used SSO ticket');
    }

    if (Date.now() > ticketData.expiresAt) {
      this.ssoTickets.delete(ticket);
      this.logger.warn(`[AUTH-SSO] ❌ Ticket đã hết hạn`);
      throw new UnauthorizedException('SSO ticket has expired (valid for 60 seconds only)');
    }

    // Xóa ticket ngay lập tức (Single Use)
    this.ssoTickets.delete(ticket);

    const user = await this.prisma.users.findUnique({
      where: { id: ticketData.userId },
      include: { wallets: true },
    });

    if (!user) {
      throw new NotFoundException('User account not found');
    }

    if (user.status && user.status.toLowerCase() === 'inactive') {
      throw new UnauthorizedException('Account has been deactivated');
    }

    // Sinh token mới cho Web SSO (kế thừa token_version hiện tại, không tăng version để tránh đá Game Client)
    const currentTokenVersion = user.token_version ?? 1;
    const tokens = await this.generateTokens(
      user.id,
      user.username,
      user.role || 'user',
      currentTokenVersion,
      'web',
    );
    // Lưu ý: Không ghi đè user.refresh_token trong DB để tránh làm vô hiệu hóa refresh token của Game Client

    this.logger.log(
      `[AUTH-SSO] ✅ Đăng nhập SSO thành công qua Web cho User "${user.username}" (Token Version: ${currentTokenVersion})`,
    );

    const equippedSkin = await this.getUserEquippedSkin(user.id);

    return {
      message: 'SSO login successful',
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
  private async generateTokens(
    userId: string,
    username: string,
    role: string,
    tokenVersion: number = 1,
    clientType: string = 'game',
  ) {
    const payload = { sub: userId, username, role, tokenVersion, clientType };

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
  private async updateRefreshToken(
    userId: string,
    refreshToken: string,
    tokenVersion?: number,
  ) {
    const refreshExpiryMinutes = Number(
      this.configService.get<number>('JWT_REFRESH_EXPIRY_MINUTES', 30),
    );
    const expiresAt = new Date(Date.now() + refreshExpiryMinutes * 60 * 1000);

    const updateData: any = {
      refresh_token: refreshToken,
      refresh_token_expires_at: expiresAt,
      updated_at: new Date(),
    };
    if (tokenVersion !== undefined) {
      updateData.token_version = tokenVersion;
    }

    await this.prisma.users.update({
      where: { id: userId },
      data: updateData,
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
