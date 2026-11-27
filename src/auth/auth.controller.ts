import {
  Controller,
  Get,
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
    summary: 'Step 1: Register account (Send OTP verification code via Email)',
    description:
      'Receive registration info (username, email, password), store temporarily in memory and send 6-digit OTP code to user email (not yet saved to DB)',
  })
  @ApiResponse({
    status: 200,
    description: 'OTP code sent to email successfully',
  })
  @ApiResponse({
    status: 409,
    description: 'Username or Email already exists in the system',
  })
  register(@Body() registerDto: RegisterDto) {
    return this.authService.register(registerDto);
  }

  // 1.2 POST /api/auth/verify-otp
  @Post('verify-otp')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Step 2: Verify OTP and complete registration (Save to DB & Issue Token)',
    description:
      'Verify 6-digit OTP (valid 5 mins). If correct, save User to DB, initialize wallet and return Access Token + Refresh Token',
  })
  @ApiResponse({
    status: 201,
    description: 'OTP verified successfully, account has been activated',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired OTP code',
  })
  verifyOtp(@Body() verifyOtpDto: VerifyOtpDto) {
    return this.authService.verifyOtp(verifyOtpDto);
  }

  // 1.3 POST /api/auth/resend-otp
  @Post('resend-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Resend OTP code (For Registration or Password Reset)',
    description:
      'Generate new 6-digit OTP and resend to email if user has not received it or old code expired',
  })
  @ApiResponse({
    status: 200,
    description: 'New OTP code resent successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Previous registration / request not found',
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
    summary: 'Step 1: Forgot password (Request OTP to reset password)',
    description:
      'Check email in DB; if valid, generate 6-digit OTP (valid 5 mins) sent to email to confirm password recovery',
  })
  @ApiResponse({
    status: 200,
    description: 'Password recovery OTP has been sent to email',
  })
  @ApiResponse({
    status: 404,
    description: 'No account found associated with this email',
  })
  requestPasswordReset(@Body() requestDto: RequestPasswordResetDto) {
    return this.authService.requestPasswordReset(requestDto);
  }

  // 2.2 POST /api/auth/reset-password
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Step 2: Verify OTP and set new password',
    description:
      'Verify 6-digit OTP code. If valid, update encrypted new password in DB and invalidate old sessions',
  })
  @ApiResponse({
    status: 200,
    description: 'Password reset successfully',
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid or expired OTP code',
  })
  @ApiResponse({
    status: 404,
    description: 'User account not found',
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
    summary: 'Login with Username & Password',
    description:
      'Authenticate user credentials and return Access Token + Refresh Token',
  })
  @ApiResponse({ status: 200, description: 'Login successful' })
  @ApiResponse({ status: 401, description: 'Incorrect username or password' })
  login(@Body() loginDto: LoginDto, @Ip() ip?: string) {
    return this.authService.login(loginDto, ip);
  }

  // 3.2 POST /api/auth/refresh-token
  @Post('refresh-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Refresh Access Token using Refresh Token (Role: User, Admin)',
  })
  @ApiResponse({ status: 200, description: 'Token refreshed successfully' })
  @ApiResponse({ status: 401, description: 'Invalid or expired token' })
  refreshToken(@Body() refreshTokenDto: RefreshTokenDto) {
    return this.authService.refreshToken(refreshTokenDto);
  }

  // 3.3 POST /api/auth/logout
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({ summary: 'Logout account (Role: User, Admin)' })
  @ApiResponse({ status: 200, description: 'Logout successful' })
  @ApiResponse({ status: 401, description: 'Unauthorized or token expired' })
  logout(@CurrentUser() user: any) {
    return this.authService.logout(user.userId, user.clientType);
  }

  // 3.5 GET /api/auth/session-check
  @Get('session-check')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({ summary: 'Check session validity for current device' })
  @ApiResponse({ status: 200, description: 'Session is valid' })
  @ApiResponse({ status: 401, description: 'Session terminated or invalid' })
  sessionCheck() {
    return { valid: true };
  }

  // 3.4 PATCH /api/auth/change-password
  @Patch('change-password')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('user', 'admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Change password for authenticated user (Role: User, Admin)',
  })
  @ApiResponse({ status: 200, description: 'Password changed successfully' })
  @ApiResponse({ status: 400, description: 'Incorrect old password or invalid input' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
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
    summary: 'Generate single-use SSO ticket from Game to Web (valid 60 seconds)',
  })
  @ApiResponse({ status: 200, description: 'SSO ticket created successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized or token expired' })
  createSsoTicket(@CurrentUser() user: any) {
    return this.authService.createSsoTicket(user.userId);
  }

  // 4.2 POST /api/auth/sso-login (Web gọi để đổi vé lấy token và đăng nhập tự động)
  @Post('sso-login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Automatic Web login with SSO ticket issued from Game',
  })
  @ApiResponse({ status: 200, description: 'SSO login successful' })
  @ApiResponse({ status: 401, description: 'Invalid or expired SSO ticket' })
  ssoLogin(@Body() ssoLoginDto: SsoLoginDto, @Ip() ip?: string) {
    return this.authService.loginWithSsoTicket(ssoLoginDto.ticket, ip);
  }

}
