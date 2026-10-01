import {
  Injectable,
  BadRequestException,
  NotFoundException,
  Logger,
  OnModuleInit,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import * as crypto from 'crypto';
import { OtpData, PendingUserData } from './otp.types';

@Injectable()
export class OtpService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger('OtpService');
  private transporter: nodemailer.Transporter | null = null;
  private cleanupInterval: NodeJS.Timeout | null = null;

  // Lưu trữ dữ liệu tạm thời trong RAM (In-Memory)
  private readonly pendingUsers = new Map<string, PendingUserData>();
  private readonly registerOtps = new Map<string, OtpData>();
  private readonly passwordResetOtps = new Map<string, OtpData>();

  // 1. Thời gian sống của mã OTP: 5 phút
  private readonly OTP_TTL_MS = 5 * 60 * 1000;

  // 2. Thời gian sống tối đa của phiên Đăng ký tạm (Pending User): 60 phút (1 tiếng)
  // Nếu sau 1 tiếng người dùng không kích hoạt tài khoản thì dữ liệu RAM sẽ tự động được giải phóng
  private readonly PENDING_USER_TTL_MS = 60 * 60 * 1000;

  // 3. Chu kỳ tự động quét rác RAM (Garbage Collection): 10 phút / lần
  private readonly CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    await this.initTransporter();
    this.startAutoCleanup();
  }

  onModuleDestroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }

  // =========================================================================
  // Cơ chế Tự động Dọn dẹp RAM (Auto-Cleanup RAM periodically)
  // =========================================================================
  private startAutoCleanup() {
    this.cleanupInterval = setInterval(() => {
      this.cleanupExpiredMemory();
    }, this.CLEANUP_INTERVAL_MS);
  }

  private cleanupExpiredMemory() {
    const now = Date.now();
    let cleanedPending = 0;
    let cleanedOtps = 0;

    // 1. Dọn dẹp pendingUsers quá 1 tiếng không xác thực
    for (const [email, user] of this.pendingUsers.entries()) {
      if (now - new Date(user.createdAt).getTime() > this.PENDING_USER_TTL_MS) {
        this.pendingUsers.delete(email);
        this.registerOtps.delete(email);
        cleanedPending++;
      }
    }

    // 2. Dọn dẹp registerOtps rác đã quá hạn 15 phút
    for (const [email, otpData] of this.registerOtps.entries()) {
      if (now - new Date(otpData.expiresAt).getTime() > 15 * 60 * 1000) {
        this.registerOtps.delete(email);
        cleanedOtps++;
      }
    }

    // 3. Dọn dẹp passwordResetOtps rác đã quá hạn 15 phút
    for (const [email, otpData] of this.passwordResetOtps.entries()) {
      if (now - new Date(otpData.expiresAt).getTime() > 15 * 60 * 1000) {
        this.passwordResetOtps.delete(email);
        cleanedOtps++;
      }
    }

    if (cleanedPending > 0 || cleanedOtps > 0) {
      this.logger.log(
        `[OTP-CLEANUP] 🧹 Tự động giải phóng RAM: Đã xóa ${cleanedPending} yêu cầu đăng ký bỏ dở (> 1 tiếng) & ${cleanedOtps} OTP rác quá hạn`,
      );
    }
  }

  private async initTransporter() {
    const host = this.configService.get<string>('MAIL_HOST', 'smtp.gmail.com');
    const port = Number(this.configService.get<number>('MAIL_PORT', 587));
    const secure = this.configService.get<string>('MAIL_SECURE', 'false') === 'true';
    const rawUser = this.configService.get<string>('MAIL_USER');
    const rawPass = this.configService.get<string>('MAIL_PASSWORD');

    const user = rawUser ? rawUser.trim() : '';
    // Tự động loại bỏ khoảng trắng thừa trong App Password của Gmail
    const pass = rawPass ? rawPass.replace(/\s+/g, '').trim() : '';

    if (!user || !pass) {
      this.logger.warn(
        '⚠️ Chưa cấu hình MAIL_USER hoặc MAIL_PASSWORD trong .env! Chức năng gửi mail OTP sẽ hoạt động ở chế độ Demo/Mock (in OTP ra terminal).',
      );
      this.transporter = null;
      return;
    }

    try {
      if (host === 'smtp.gmail.com' || user.toLowerCase().endsWith('@gmail.com')) {
        this.transporter = nodemailer.createTransport({
          service: 'gmail',
          auth: { user, pass },
        });
      } else {
        this.transporter = nodemailer.createTransport({
          host,
          port,
          secure,
          auth: { user, pass },
        });
      }

      await this.transporter.verify();
      this.logger.log(`📧 Kết nối SMTP Mail Server thành công với tài khoản: ${user}`);
    } catch (error: any) {
      this.logger.error(
        `❌ Lỗi kết nối SMTP Mail Server (${user}): ${error?.message || error}. Vui lòng kiểm tra lại MAIL_USER / Mật khẩu ứng dụng (App Password) trong .env.`,
      );
      // Đặt transporter null để fallback log console khi test
      this.transporter = null;
    }
  }

  // =========================================================================
  // Helper: Sinh mã OTP 6 số ngẫu nhiên an toàn
  // =========================================================================
  generateOtp(): string {
    return crypto.randomInt(100000, 1000000).toString();
  }

  // =========================================================================
  // 1. Quản lý OTP Đăng ký (Register)
  // =========================================================================
  async saveRegisterOtp(email: string, userData: PendingUserData): Promise<string> {
    const normalizedEmail = email.trim().toLowerCase();
    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + this.OTP_TTL_MS);

    // Lưu vào Map In-Memory
    this.pendingUsers.set(normalizedEmail, userData);
    this.registerOtps.set(normalizedEmail, { otp, expiresAt, attempts: 0 });

    this.logger.log(
      `[OTP-REGISTER] 📝 Đã tạo mã OTP [${otp}] cho email: ${normalizedEmail} (Hết hạn lúc: ${expiresAt.toLocaleTimeString()})`,
    );

    await this.sendOtpEmail(normalizedEmail, otp, 'register', userData.displayName || userData.username);
    return otp;
  }

  verifyRegisterOtp(email: string, inputOtp: string): PendingUserData {
    const normalizedEmail = email.trim().toLowerCase();
    const otpData = this.registerOtps.get(normalizedEmail);
    const pendingUser = this.pendingUsers.get(normalizedEmail);

    if (!pendingUser) {
      throw new BadRequestException('Không tìm thấy thông tin đăng ký cho email này hoặc phiên đăng ký đã hết hạn (> 1 tiếng). Vui lòng đăng ký lại');
    }

    if (!otpData) {
      throw new BadRequestException('Mã OTP đã hết hạn. Vui lòng nhấn "Gửi lại OTP" để nhận mã mới');
    }

    if (new Date() > otpData.expiresAt) {
      this.registerOtps.delete(normalizedEmail);
      // VẪN GIỮ LẠI pendingUsers trong vòng 1 tiếng để người dùng có thể bấm Resend OTP nhận mã mới
      throw new BadRequestException('Mã OTP đã hết hạn (chỉ có hiệu lực trong 5 phút). Vui lòng nhấn "Gửi lại OTP"');
    }

    if (otpData.otp !== inputOtp.trim()) {
      otpData.attempts += 1;
      if (otpData.attempts >= 5) {
        this.registerOtps.delete(normalizedEmail);
        throw new BadRequestException('Bạn đã nhập sai OTP quá 5 lần. Vui lòng nhấn "Gửi lại OTP" để nhận mã mới');
      }
      throw new BadRequestException(`Mã OTP không chính xác. Bạn còn ${5 - otpData.attempts} lần thử`);
    }

    // XÓA NGAY LẬP TỨC KHỎI RAM SAU KHI XÁC THỰC THÀNH CÔNG
    this.registerOtps.delete(normalizedEmail);
    this.pendingUsers.delete(normalizedEmail);

    return pendingUser;
  }

  // =========================================================================
  // 2. Quản lý OTP Đặt lại mật khẩu (Password Reset)
  // =========================================================================
  async savePasswordResetOtp(email: string, recipientName?: string): Promise<string> {
    const normalizedEmail = email.trim().toLowerCase();
    const otp = this.generateOtp();
    const expiresAt = new Date(Date.now() + this.OTP_TTL_MS);

    this.passwordResetOtps.set(normalizedEmail, { otp, expiresAt, attempts: 0 });

    this.logger.log(
      `[OTP-RESET-PW] 🔑 Đã tạo mã OTP [${otp}] khôi phục mật khẩu cho: ${normalizedEmail} (Hết hạn lúc: ${expiresAt.toLocaleTimeString()})`,
    );

    await this.sendOtpEmail(normalizedEmail, otp, 'reset_password', recipientName);
    return otp;
  }

  verifyPasswordResetOtp(email: string, inputOtp: string): boolean {
    const normalizedEmail = email.trim().toLowerCase();
    const otpData = this.passwordResetOtps.get(normalizedEmail);

    if (!otpData) {
      throw new BadRequestException('Mã OTP đã hết hạn hoặc chưa được tạo. Vui lòng nhấn "Gửi lại OTP"');
    }

    if (new Date() > otpData.expiresAt) {
      this.passwordResetOtps.delete(normalizedEmail);
      throw new BadRequestException('Mã OTP đã hết hạn (chỉ có hiệu lực trong 5 phút). Vui lòng nhấn "Gửi lại OTP"');
    }

    if (otpData.otp !== inputOtp.trim()) {
      otpData.attempts += 1;
      if (otpData.attempts >= 5) {
        this.passwordResetOtps.delete(normalizedEmail);
        throw new BadRequestException('Bạn đã nhập sai OTP quá 5 lần. Vui lòng nhấn "Gửi lại OTP" để nhận mã mới');
      }
      throw new BadRequestException(`Mã OTP không chính xác. Bạn còn ${5 - otpData.attempts} lần thử`);
    }

    return true;
  }

  clearPasswordResetOtp(email: string): void {
    // XÓA NGAY LẬP TỨC KHỎI RAM SAU KHI ĐẶT LẠI MẬT KHẨU THÀNH CÔNG
    this.passwordResetOtps.delete(email.trim().toLowerCase());
  }

  // =========================================================================
  // 3. Gửi lại mã OTP (Resend OTP)
  // =========================================================================
  async resendOtp(
    email: string,
    type: 'register' | 'reset_password',
    recipientName?: string,
  ): Promise<{ message: string; expiresAt: Date }> {
    const normalizedEmail = email.trim().toLowerCase();

    if (type === 'register') {
      const pendingUser = this.pendingUsers.get(normalizedEmail);
      if (!pendingUser) {
        throw new NotFoundException('Không tìm thấy thông tin đăng ký đang chờ xác thực cho email này hoặc phiên đăng ký đã hết hạn (> 1 tiếng). Vui lòng thực hiện đăng ký tài khoản');
      }

      const otp = this.generateOtp();
      const expiresAt = new Date(Date.now() + this.OTP_TTL_MS);
      this.registerOtps.set(normalizedEmail, { otp, expiresAt, attempts: 0 });

      this.logger.log(`[OTP-RESEND] 🔄 Gửi lại OTP [${otp}] đăng ký cho: ${normalizedEmail}`);
      await this.sendOtpEmail(normalizedEmail, otp, 'register', pendingUser.displayName || pendingUser.username);

      return {
        message: 'Mã OTP đăng ký mới đã được gửi tới email của bạn',
        expiresAt,
      };
    } else {
      // type === 'reset_password'
      const otp = this.generateOtp();
      const expiresAt = new Date(Date.now() + this.OTP_TTL_MS);
      this.passwordResetOtps.set(normalizedEmail, { otp, expiresAt, attempts: 0 });

      this.logger.log(`[OTP-RESEND] 🔄 Gửi lại OTP [${otp}] khôi phục mật khẩu cho: ${normalizedEmail}`);
      await this.sendOtpEmail(normalizedEmail, otp, 'reset_password', recipientName);

      return {
        message: 'Mã OTP khôi phục mật khẩu mới đã được gửi tới email của bạn',
        expiresAt,
      };
    }
  }

  // =========================================================================
  // Helper: Gửi Email HTML đẹp mắt
  // =========================================================================
  private async sendOtpEmail(
    to: string,
    otp: string,
    type: 'register' | 'reset_password',
    recipientName?: string,
  ) {
    // Nếu transporter chưa được khởi tạo thì thử khởi tạo lại
    if (!this.transporter) {
      await this.initTransporter();
    }

    const appName = this.configService.get<string>('APP_NAME', 'TrollArena Game');
    const mailUser = this.configService.get<string>('MAIL_USER');
    const mailFrom =
      this.configService.get<string>('MAIL_FROM') ||
      `"${appName}" <${mailUser || 'no-reply@trollarena.com'}>`;

    const isRegister = type === 'register';
    const subject = isRegister
      ? `[${appName}] Mã xác thực OTP kích hoạt tài khoản`
      : `[${appName}] Mã xác thực OTP đặt lại mật khẩu`;

    const title = isRegister ? 'XÁC THỰC ĐĂNG KÝ TÀI KHOẢN' : 'YÊU CẦU ĐẶT LẠI MẬT KHẨU';
    const message = isRegister
      ? `Chào mừng <strong>${recipientName || 'Chiến Binh'}</strong> gia nhập đấu trường ${appName}! Dưới đây là mã xác thực OTP để hoàn tất đăng ký tài khoản của bạn:`
      : `Xin chào <strong>${recipientName || 'Chiến Binh'}</strong>! Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản liên kết với email này. Dưới đây là mã xác thực OTP của bạn:`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body {
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      background-color: #0d1117;
      margin: 0;
      padding: 0;
      color: #c9d1d9;
    }
    .container {
      max-width: 560px;
      margin: 30px auto;
      background: linear-gradient(145deg, #161b22, #0d1117);
      border: 1px solid #30363d;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
    }
    .header {
      background: linear-gradient(135deg, #ff5722, #e91e63, #9c27b0);
      padding: 30px 20px;
      text-align: center;
      color: #ffffff;
    }
    .header h1 {
      margin: 0;
      font-size: 26px;
      font-weight: 800;
      letter-spacing: 2px;
      text-transform: uppercase;
    }
    .header p {
      margin: 6px 0 0 0;
      font-size: 14px;
      opacity: 0.9;
    }
    .content {
      padding: 35px 30px;
      text-align: center;
    }
    .title {
      font-size: 18px;
      font-weight: 700;
      color: #58a6ff;
      margin-bottom: 16px;
      text-transform: uppercase;
      letter-spacing: 1px;
    }
    .message {
      font-size: 15px;
      line-height: 1.6;
      color: #8b949e;
      margin-bottom: 25px;
    }
    .otp-box {
      background: #21262d;
      border: 2px dashed #f0883e;
      border-radius: 12px;
      padding: 20px;
      margin: 25px 0;
      display: inline-block;
      min-width: 240px;
    }
    .otp-code {
      font-family: 'Consolas', 'Courier New', monospace;
      font-size: 38px;
      font-weight: 900;
      letter-spacing: 8px;
      color: #ffa657;
      margin: 0;
    }
    .expire-note {
      font-size: 13px;
      color: #f85149;
      margin-top: 12px;
      font-weight: 600;
    }
    .warning {
      background-color: rgba(240, 136, 62, 0.1);
      border-left: 4px solid #f0883e;
      padding: 12px 16px;
      margin-top: 25px;
      text-align: left;
      font-size: 13px;
      color: #d29922;
      border-radius: 0 8px 8px 0;
    }
    .footer {
      background-color: #161b22;
      padding: 20px;
      text-align: center;
      font-size: 12px;
      color: #6e7681;
      border-top: 1px solid #30363d;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎮 ${appName}</h1>
      <p>Hệ Thống Xác Thực Bảo Mật Game</p>
    </div>
    <div class="content">
      <div class="title">${title}</div>
      <div class="message">${message}</div>
      
      <div class="otp-box">
        <div class="otp-code">${otp}</div>
      </div>
      
      <div class="expire-note">⏱️ Mã OTP có hiệu lực trong vòng 5 phút</div>

      <div class="warning">
        🔒 <strong>Lưu ý bảo mật:</strong> Tuyệt đối không chia sẻ mã OTP này cho bất kỳ ai, kể cả Admin của ${appName}. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.
      </div>
    </div>
    <div class="footer">
      <p>© ${new Date().getFullYear()} ${appName}. All rights reserved.</p>
      <p>Email này được gửi tự động, vui lòng không phản hồi trực tiếp.</p>
    </div>
  </div>
</body>
</html>
    `;

    if (!this.transporter) {
      this.logger.warn(`[OTP-MOCK] 📨 [MOCK EMAIL] Transporter chưa sẵn sàng. Gửi tới ${to} | OTP: ${otp} | Loại: ${type}`);
      return;
    }

    try {
      await this.transporter.sendMail({
        from: mailFrom,
        to,
        subject,
        html: htmlContent,
      });
      this.logger.log(`[OTP-SEND-MAIL] 🚀 Đã gửi email OTP thực tế thành công tới: ${to}`);
    } catch (error: any) {
      this.logger.error(`[OTP-SEND-MAIL] ❌ Lỗi gửi email tới ${to}: ${error?.message || error}`);
      throw new BadRequestException('Không thể gửi email OTP. Vui lòng kiểm tra lại địa chỉ email hoặc thử lại sau');
    }
  }
}
