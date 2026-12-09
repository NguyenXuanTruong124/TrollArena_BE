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

  @Get('packages')
  @ApiOperation({
    summary: 'Get Gem Packages',
    description: 'Returns list of Gem top-up packages in VND with bonuses',
  })
  @ApiResponse({ status: 200, description: 'Get packages successfully' })
  getPackages() {
    return this.paymentsService.getGemPackages();
  }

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

  @Get(':transactionId')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Get payment details',
    description: 'Look up a transaction UUID or PayOS order code. Pending orders confirmed as PAID are synchronized and Gems are credited automatically.',
  })
  @ApiParam({ name: 'transactionId', description: 'Transaction UUID or order code' })
  @ApiResponse({ status: 200, description: 'Transaction retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Transaction not found' })
  getPaymentDetail(
    @CurrentUser() user: any,
    @Param('transactionId') transactionId: string,
  ) {
    return this.paymentsService.getPaymentDetail(user.userId, transactionId);
  }

  @Post(':orderCode/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Cancel payment',
    description: 'Cancel a pending PayOS payment and update its database status to cancelled',
  })
  @ApiParam({ name: 'orderCode', description: 'PayOS order code or transaction UUID' })
  @ApiResponse({ status: 200, description: 'Payment cancelled successfully' })
  @ApiResponse({ status: 400, description: 'Paid orders cannot be cancelled' })
  @ApiResponse({ status: 404, description: 'Payment order not found' })
  cancelPayment(
    @CurrentUser() user: any,
    @Param('orderCode') orderCode: string,
  ) {
    const isAdmin = user.role === 'admin';
    return this.paymentsService.cancelPayment(user.userId, orderCode, isAdmin);
  }

  @Post('confirm-webhook')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: '[Admin] Register PayOS webhook URL',
    description: 'Configure a webhook URL for automatic PayOS transaction notifications',
  })
  confirmWebhook(@Body('webhookUrl') webhookUrl: string) {
    return this.paymentsService.confirmWebhookUrl(webhookUrl);
  }
}
