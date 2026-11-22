import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
  ApiBody,
} from '@nestjs/swagger';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto, WebhookPaymentDto } from './dto/create-payment.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Payment')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  // =========================================================================
  // 1. GET /api/payments/packages - Xem danh sách các gói nạp Gems
  // =========================================================================
  @Get('packages')
  @ApiOperation({
    summary: 'Get Gem Packages',
    description: 'Returns list of Gem top-up packages in VND with bonuses',
  })
  @ApiResponse({ status: 200, description: 'Get packages successfully' })
  getPackages() {
    return this.paymentsService.getGemPackages();
  }

  // =========================================================================
  // 2. POST /api/payments - Tạo đơn nạp tiền & Link thanh toán PayOS (Trọn gói)
  // =========================================================================
  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Create payment for Gems top-up via PayOS VietQR',
    description: 'Player selects a top-up package or custom amount. Returns Checkout URL and VietQR code for payment',
  })
  @ApiResponse({ status: 201, description: 'PayOS payment link created successfully' })
  @ApiResponse({ status: 400, description: 'Invalid top-up package or amount' })
  createPayment(@CurrentUser() user: any, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.createPayment(user.userId, dto);
  }

  // =========================================================================
  // 3. POST /api/payments/webhook - Nhận thông báo giao dịch từ PayOS
  // =========================================================================
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'PayOS payment result webhook',
    description: 'PayOS calls this webhook on transaction completion. Verifies SHA-256 signature and credits Gems into player wallet',
  })
  @ApiBody({ type: WebhookPaymentDto })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid signature' })
  handleWebhook(@Body() webhookBody: any) {
    return this.paymentsService.handleWebhook(webhookBody);
  }

  // =========================================================================
  // 4. GET /api/payments/history - Lịch sử giao dịch nạp tiền của người chơi
  // =========================================================================
  @Get('history')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Get player payment history',
    description: 'Get list of top-up transactions with status for current user',
  })
  @ApiQuery({ name: 'page', required: false, example: 1, description: 'Page' })
  @ApiQuery({ name: 'limit', required: false, example: 20, description: 'Limit' })
  @ApiResponse({ status: 200, description: 'Get payment history successfully' })
  getPaymentHistory(
    @CurrentUser() user: any,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ) {
    return this.paymentsService.getPaymentHistory(
      user.userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }

  // =========================================================================
  // 5. GET /api/payments/{transactionId} - Tra cứu chi tiết đơn nạp
  // =========================================================================
  @Get(':transactionId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Tra cứu chi tiết đơn nạp (Get Payment Detail)',
    description: 'Tra cứu theo transactionId (UUID) hoặc orderCode (mã đơn hàng PayOS). Nếu đơn đang pending mà PayOS đã báo PAID, hệ thống tự động đồng bộ và cộng Gems ngay lập tức',
  })
  @ApiParam({ name: 'transactionId', description: 'UUID của giao dịch hoặc mã đơn hàng orderCode' })
  @ApiResponse({ status: 200, description: 'Lấy thông tin giao dịch thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy giao dịch' })
  getPaymentDetail(
    @CurrentUser() user: any,
    @Param('transactionId') transactionId: string,
  ) {
    return this.paymentsService.getPaymentDetail(user.userId, transactionId);
  }

  // =========================================================================
  // 6. POST /api/payments/{orderCode}/cancel - Người chơi hoặc Admin hủy đơn nạp
  // =========================================================================
  @Post(':orderCode/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Hủy đơn nạp tiền (Cancel Payment)',
    description: 'Chủ động hủy đơn nạp tiền đang ở trạng thái pending trên PayOS và cập nhật trạng thái database thành cancelled',
  })
  @ApiParam({ name: 'orderCode', description: 'Mã đơn hàng PayOS hoặc UUID giao dịch' })
  @ApiResponse({ status: 200, description: 'Hủy đơn thành công' })
  @ApiResponse({ status: 400, description: 'Đơn đã thanh toán thành công, không thể hủy' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy đơn nạp' })
  cancelPayment(
    @CurrentUser() user: any,
    @Param('orderCode') orderCode: string,
  ) {
    const isAdmin = user.role === 'admin';
    return this.paymentsService.cancelPayment(user.userId, orderCode, isAdmin);
  }

  // =========================================================================
  // Helper: Đăng ký Webhook URL với PayOS (Dành cho Admin)
  // =========================================================================
  @Post('confirm-webhook')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: '[Admin] Đăng ký Webhook URL với PayOS',
    description: 'Thiết lập Webhook URL nhận thông báo giao dịch tự động từ PayOS',
  })
  confirmWebhook(@Body('webhookUrl') webhookUrl: string) {
    return this.paymentsService.confirmWebhookUrl(webhookUrl);
  }
}
