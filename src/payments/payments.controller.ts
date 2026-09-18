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
    summary: 'Xem danh sách gói nạp Gems (Get Gem Packages)',
    description: 'Trả về bảng giá các gói nạp Gems bằng tiền VNĐ kèm theo ưu đãi phần trăm thưởng thêm',
  })
  @ApiResponse({ status: 200, description: 'Lấy danh sách gói nạp thành công' })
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
    summary: 'Tạo thanh toán nạp Gems qua VietQR PayOS (Create Payment)',
    description: 'API trọn gói: Người chơi chọn gói nạp (vd: GEM_110) hoặc nhập số tiền tùy ý. Trả về ngay lập tức Checkout URL và mã VietQR để thanh toán',
  })
  @ApiResponse({ status: 201, description: 'Khởi tạo link thanh toán PayOS thành công' })
  @ApiResponse({ status: 400, description: 'Gói nạp hoặc số tiền không hợp lệ' })
  createPayment(@CurrentUser() user: any, @Body() dto: CreatePaymentDto) {
    return this.paymentsService.createPayment(user.userId, dto);
  }

  // =========================================================================
  // 3. POST /api/payments/webhook - Nhận thông báo giao dịch từ PayOS
  // =========================================================================
  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Webhook nhận kết quả thanh toán từ PayOS (Payment Webhook)',
    description: 'PayOS tự động gọi API này khi giao dịch VietQR hoàn tất. Hệ thống xác thực chữ ký số SHA-256 (Verify Payment) và tự động cộng Gems (Add Purchased Gem) vào ví người chơi',
  })
  @ApiBody({ type: WebhookPaymentDto })
  @ApiResponse({ status: 200, description: 'Xử lý webhook thành công' })
  @ApiResponse({ status: 400, description: 'Chữ ký số không hợp lệ' })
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
    summary: 'Lịch sử nạp tiền của người chơi (Get Payment History)',
    description: 'Lấy danh sách các giao dịch nạp tiền của tài khoản đang đăng nhập kèm trạng thái',
  })
  @ApiQuery({ name: 'page', required: false, example: 1, description: 'Trang' })
  @ApiQuery({ name: 'limit', required: false, example: 20, description: 'Số bản ghi/trang' })
  @ApiResponse({ status: 200, description: 'Lấy lịch sử nạp thành công' })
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
