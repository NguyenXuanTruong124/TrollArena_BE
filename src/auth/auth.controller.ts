import {
  Controller,
  Post,
  Patch,
  Body,
  UseGuards,
  HttpCode,
  HttpStatus,
  Ip,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RequestPasswordResetDto } from './dto/request-password-reset.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { ResendOtpDto } from './dto/resend-otp.dto';
import { SsoLoginDto } from './dto/sso-login.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { RolesGuard } from './guards/roles.guard';
import { Roles } from './decorators/roles.decorator';
import { CurrentUser } from './decorators/current-user.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // =========================================================================
  // 1. Luồng Đăng ký tài khoản với OTP
  // =========================================================================

  // 1.1 POST /api/auth/register
  @Post('register')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Bước 1: Đăng ký tài khoản (Gửi mã xác thực OTP qua Email)',
    description:
      'Nhận thông tin đăng ký (username, email, password), lưu tạm vào RAM và gửi mã OTP 6 số tới email của người dùng (chưa lưu vào DB)',
  })
  @ApiResponse({
    status: 200,
    description: 'Mã OTP đã được gửi đến email thành công',
  })
  @ApiResponse({
    status: 409,
    description: 'Username hoặc Email đã tồn tại trong hệ thống',
  })
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  // 1.2 POST /api/auth/verify-otp
  @Post('verify-otp')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Bước 2: Xác thực OTP hoàn tất Đăng ký (Lưu vào DB & Cấp Token)',
    description:
      'Kiểm tra mã OTP 6 số (hạn 5 phút). Nếu đúng sẽ chính thức lưu User vào DB, tạo ví tiền ban đầu và trả về Access Token + Refresh Token',
  })
  @ApiResponse({
    status: 201,
    description: 'Xác thực OTP thành công, tài khoản đã được kích hoạt',
  })
  @ApiResponse({
    status: 400,
    description: 'Mã OTP không đúng hoặc đã hết hạn',
  })
  verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.authService.verifyOtp(verifyOtpDto);
  }

  // 1.3 POST /api/auth/resend-otp
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gửi lại mã OTP (Dành cho Đăng ký hoặc Quên mật khẩu)',
    description:
      'Tạo mã OTP 6 số mới và gửi lại vào Email nếu người dùng chưa nhận được hoặc mã cũ đã hết hạn',
  })
  @ApiResponse({
    status: 200,
    description: 'Mã OTP mới đã được gửi lại thành công',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy thông tin đăng ký / yêu cầu trước đó',
  })
  resendOtp(@Body() resendOtpDto: ResendOtpDto) {
    return this.authService.resendOtp(resendOtpDto);
  }

  // =========================================================================
  // 2. Luồng Quên & Đặt lại mật khẩu (Password Reset)
  // =========================================================================

  // 2.1 POST /api/auth/request-password-reset
  @Post('request-password-reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Bước 1: Quên mật khẩu (Yêu cầu gửi OTP đặt lại mật khẩu)',
    description:
      'Kiểm tra email trong DB, nếu hợp lệ sẽ sinh mã OTP 6 số (hạn 5 phút) gửi tới email để xác nhận khôi phục mật khẩu',
  })
  @ApiResponse({
    status: 200,
    description: 'Mã OTP khôi phục mật khẩu đã được gửi đến email',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy tài khoản liên kết với email này',
  })
  requestPasswordReset(@Body() requestDto: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(requestDto);
  }

  // 2.2 POST /api/auth/reset-password
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Bước 2: Xác thực OTP và Đặt mật khẩu mới',
    description:
      'Xác thực mã OTP 6 số. Nếu hợp lệ, cập nhật mật khẩu mới đã mã hóa vào DB và đăng xuất khỏi mọi phiên đăng nhập cũ',
  })
  @ApiResponse({
    status: 200,
    description: 'Đặt lại mật khẩu thành công',
  })
  @ApiResponse({
    status: 400,
    description: 'Mã OTP không đúng hoặc đã hết hạn',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy tài khoản người dùng',
  })
  resetPassword(@Body() resetDto: ResetPasswordDto) {
    return this.authService.resetPassword(resetDto);
  }

  // =========================================================================
  // 3. Luồng Đăng nhập, Refresh Token & Đăng xuất
  // =========================================================================

  // 3.1 POST /api/auth/login
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập tài khoản bằng Username & Mật khẩu',
    description:
      'Xác thực tài khoản qua username và password, trả về Access Token + Refresh Token',
  })
  @ApiResponse({ status: 200, description: 'Đăng nhập thành công' })
  @ApiResponse({ status: 401, description: 'Sai tài khoản hoặc mật khẩu' })
  login(@Body() loginDto: LoginDto, @Ip() ip?: string) {
    return this.authService.login(loginDto, ip);
  }

  // 3.2 POST /api/auth/refresh-token
  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Làm mới Access Token bằng Refresh Token (Role: User, Admin)',
  })
  @ApiResponse({ status: 200, description: 'Làm mới token thành công' })
  @ApiResponse({ status: 401, description: 'Token không hợp lệ hoặc đã hết hạn' })
  refreshToken(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refreshToken(refreshTokenDto);
  }

  // 3.3 POST /api/auth/logout
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({ summary: 'Đăng xuất tài khoản (Role: User, Admin)' })
  @ApiResponse({ status: 200, description: 'Đăng xuất thành công' })
  @ApiResponse({ status: 401, description: 'Chưa đăng nhập hoặc token hết hạn' })
  logout(@CurrentUser() user: any) {
    return this.authService.logout(user.userId);
  }

  // 3.4 PATCH /api/auth/change-password
  @Patch('change-password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Đổi mật khẩu người dùng đang đăng nhập (Role: User, Admin)',
  })
  @ApiResponse({ status: 200, description: 'Đổi mật khẩu thành công' })
  @ApiResponse({ status: 400, description: 'Mật khẩu cũ không chính xác' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực' })
  changePassword(
    @CurrentUser() user: any,
    @Body() changePasswordDto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(user.userId, changePasswordDto);
  }

  // =========================================================================
  // 4. Luồng Single Sign-On (SSO) từ Game sang Web
  // =========================================================================

  // 4.1 POST /api/auth/sso-ticket (Game gọi để xin vé 60s chuyển sang Web)
  @Post('sso-ticket')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Tạo mã vé SSO đăng nhập nhanh từ Game sang Web (Hạn 60s, dùng 1 lần)',
  })
  @ApiResponse({ status: 200, description: 'Tạo mã vé SSO thành công' })
  @ApiResponse({ status: 401, description: 'Chưa xác thực hoặc token hết hạn' })
  createSsoTicket(@CurrentUser() user: any) {
    return this.authService.createSsoTicket(user.userId);
  }

  // 4.2 POST /api/auth/sso-login (Web gọi để đổi vé lấy token và đăng nhập tự động)
  @Post('sso-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đăng nhập Web tự động bằng mã vé SSO được cấp từ Game',
  })
  @ApiResponse({ status: 200, description: 'Đăng nhập SSO thành công' })
  @ApiResponse({ status: 401, description: 'Mã vé SSO không hợp lệ hoặc đã hết hạn' })
  ssoLogin(@Body() ssoLoginDto: SsoLoginDto, @Ip() ip?: string) {
    return this.authService.loginWithSsoTicket(ssoLoginDto.ticket, ip);
  }

}
