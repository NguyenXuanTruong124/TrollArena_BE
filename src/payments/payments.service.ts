import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  InternalServerErrorException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { CurrencyService } from '../currency/currency.service';
import { PayOS } from '@payos/node';
import { GemPackage } from './payments.constants';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { Prisma } from '@prisma/client';

@Injectable()
export class PaymentsService implements OnModuleInit {
  private readonly logger = new Logger('PaymentsService');
  private readonly payOS: PayOS;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly currencyService: CurrencyService,
  ) {
    const clientId = this.configService.get<string>('PAYOS_CLIENT_ID');
    const apiKey = this.configService.get<string>('PAYOS_API_KEY');
    const checksumKey = this.configService.get<string>('PAYOS_CHECKSUM_KEY');

    if (!clientId || !apiKey || !checksumKey) {
      this.logger.error('❌ Thiếu cấu hình biến môi trường PAYOS trong .env!');
      throw new InternalServerErrorException('PayOS configuration is incomplete');
    }

    this.payOS = new PayOS({
      clientId,
      apiKey,
      checksumKey,
    });

    this.logger.log('💳 Khởi tạo PayOS Client thành công');
  }

  async onModuleInit() {
    // 1. Quét và dọn dẹp các đơn pending quá hạn (15 phút) ngay khi server khởi động
    this.cleanupExpiredPayments().catch((err) => {
      this.logger.error(`[PAYMENT-INIT-CLEANUP] Lỗi: ${err?.message}`);
    });

    // 2. Chạy định kỳ mỗi 5 phút để dọn dẹp các đơn pending hết hạn
    setInterval(() => {
      this.cleanupExpiredPayments().catch((err) => {
        this.logger.error(`[PAYMENT-CRON-CLEANUP] Lỗi: ${err?.message}`);
      });
    }, 5 * 60 * 1000);

    // 3. Tự động nạp 6 gói nạp mẫu vào DB nếu bảng gem_packages đang rỗng
    this.seedDefaultPackagesIfEmpty().catch((err) => {
      this.logger.warn(`[GEM-PACKAGES-SEED] ${err?.message}`);
    });
  }

  private async seedDefaultPackagesIfEmpty() {
    try {
      const model = (this.prisma as any).gem_packages;
      if (!model) return;

      const count = await model.count();
      if (count === 0) {
        this.logger.log('[GEM-PACKAGES-SEED] 🌱 Đang khởi tạo 6 gói nạp mẫu vào Database...');
        const defaultPackages = [
          { name: 'Túi Gems Nhỏ', amount_vnd: 10000, gem_amount: 50, description: 'Nạp 10.000đ nhận 50 Gems' },
          { name: 'Túi Gems Vừa', amount_vnd: 20000, gem_amount: 110, description: 'Nạp 20.000đ nhận 110 Gems' },
          { name: 'Rương Gems Đồng', amount_vnd: 50000, gem_amount: 300, description: 'Nạp 50.000đ nhận 300 Gems' },
          { name: 'Rương Gems Bạc', amount_vnd: 100000, gem_amount: 650, description: 'Nạp 100.000đ nhận 650 Gems' },
          { name: 'Rương Gems Vàng', amount_vnd: 200000, gem_amount: 1400, description: 'Nạp 200.000đ nhận 1400 Gems' },
          { name: 'Kho Báu Gems Hoàng Gia', amount_vnd: 500000, gem_amount: 4000, description: 'Nạp 500.000đ nhận 4000 Gems' },
        ];

        for (const pkg of defaultPackages) {
          await model.create({
            data: {
              ...pkg,
              is_active: true,
            },
          });
        }
        this.logger.log('[GEM-PACKAGES-SEED] ✅ Đã nạp thành công 6 gói nạp mẫu vào Database!');
      }
    } catch (err: any) {
      this.logger.warn(`[GEM-PACKAGES-SEED] Không thể auto-seed gói nạp: ${err?.message}`);
    }
  }

  // =========================================================================
  // 1. GET /api/payments/packages - Lấy danh sách gói nạp Gems
  // =========================================================================
  async getGemPackages(): Promise<{ packages: any[]; conversionRateText: string }> {
    try {
      const dbPackages = await (this.prisma as any).gem_packages?.findMany({
        where: { is_active: true },
        orderBy: { amount_vnd: 'asc' },
      });
      if (dbPackages && dbPackages.length > 0) {
        return {
          packages: dbPackages.map((p: any) => ({
            id: p.id,
            name: p.name,
            amountVnd: p.amount_vnd,
            totalGems: p.gem_amount,
            gemAmount: p.gem_amount,
            description: p.description || '',
            isActive: p.is_active,
          })),
          conversionRateText: 'Select a top-up package to receive the corresponding amount of Gems',
        };
      }
    } catch (err: any) {
      this.logger.warn(`[GEM-PACKAGES] Không thể truy vấn DB gói nạp: ${err?.message}`);
    }

    return {
      packages: [],
      conversionRateText: 'Select a top-up package to receive the corresponding amount of Gems',
    };
  }

  // =========================================================================
  // 2. POST /api/payments - Tạo đơn nạp tiền & Link thanh toán PayOS (All-in-one)
  // =========================================================================
  async createPayment(userId: string, dto: CreatePaymentDto) {
    this.logger.log(`[PAYMENT-CREATE] 🚀 Người chơi ${userId} yêu cầu tạo đơn nạp tiền`);

    // Kiểm tra người chơi có tồn tại không
    const user = await this.prisma.users.findUnique({
      where: { id: userId },
      select: { id: true, username: true, display_name: true },
    });

    if (!user) {
      this.logger.warn(`[PAYMENT-CREATE] ❌ Không tìm thấy User ID: ${userId}`);
      throw new NotFoundException('Player not found');
    }

    if (!dto.packageId) {
      throw new BadRequestException('Please select a top-up package (packageId)');
    }

    let selectedPackage: any = null;
    try {
      const pkg = await (this.prisma as any).gem_packages?.findFirst({
        where: { id: dto.packageId, is_active: true },
      });
      if (pkg) {
        selectedPackage = {
          id: pkg.id,
          name: pkg.name,
          amountVnd: pkg.amount_vnd,
          totalGems: pkg.gem_amount,
        };
      }
    } catch (err: any) {
      this.logger.error(`[PAYMENT-CREATE] Lỗi truy vấn DB gói nạp: ${err?.message}`);
    }

    if (!selectedPackage) {
      throw new BadRequestException(`Top-up package "${dto.packageId}" is invalid or inactive`);
    }

    const finalAmount = selectedPackage.amountVnd;
    const finalGems = selectedPackage.totalGems;
    const packageName = selectedPackage.name;

    // Tạo mã orderCode duy nhất (PayOS quy định orderCode là số nguyên an toàn)
    // Dùng timestamp kết hợp 4 số ngẫu nhiên đảm bảo tính duy nhất và không bị trùng
    const orderCode = Number(Date.now().toString().slice(-6) + Math.floor(1000 + Math.random() * 9000));

    const returnUrl =
      dto.returnUrl ||
      this.configService.get<string>('PAYOS_RETURN_URL') ||
      'https://truongnguyen.me/successfulpayment';

    const cancelUrl =
      dto.cancelUrl ||
      this.configService.get<string>('PAYOS_CANCEL_URL') ||
      'https://truongnguyen.me/payment/cancel';

    // Mô tả giao dịch cho PayOS (giới hạn tối đa 25 ký tự không dấu)
    const description = `NAP ${finalGems} GEMS`.slice(0, 25);

    this.logger.log(
      `[PAYMENT-CREATE] 📝 Tạo đơn nạp OrderCode: ${orderCode} | ${finalAmount} VNĐ -> ${finalGems} Gems`,
    );

    // 1. Lưu bản ghi vào bảng payments trong Database
    const payment = await this.prisma.payments.create({
      data: {
        user_id: userId,
        gateway_transaction_id: String(orderCode),
        amount: new Prisma.Decimal(finalAmount),
        fiat_currency: 'VND',
        gem_amount: finalGems,
        status: 'pending',
      },
    });

    try {
      // 2. Lấy số phút hết hạn từ biến môi trường (mặc định 15 phút nếu chưa cấu hình)
      const expiryMinutes = Number(
        this.configService.get<number>('PAYMENT_EXPIRY_MINUTES', 15),
      );
      const expiredAt = Math.floor(Date.now() / 1000) + expiryMinutes * 60;

      // Gọi PayOS tạo Payment Link (VietQR) với thời gian hết hạn expiredAt
      const paymentResponse = await this.payOS.paymentRequests.create({
        orderCode,
        amount: finalAmount,
        description,
        cancelUrl,
        returnUrl,
        expiredAt,
        items: [
          {
            name: `${finalGems} Gems (${packageName})`,
            quantity: 1,
            price: finalAmount,
          },
        ],
      });

      this.logger.log(
        `[PAYMENT-CREATE] ✅ Tạo link thanh toán PayOS thành công! CheckoutUrl: ${paymentResponse.checkoutUrl} (Hết hạn sau: ${expiryMinutes} phút)`,
      );

      return {
        success: true,
        transactionId: payment.id,
        orderCode,
        amount: finalAmount,
        gemAmount: finalGems,
        packageName,
        description,
        checkoutUrl: paymentResponse.checkoutUrl,
        qrCode: paymentResponse.qrCode,
        accountName: paymentResponse.accountName,
        accountNumber: paymentResponse.accountNumber,
        bin: paymentResponse.bin,
        status: 'pending',
        expiredAt,
        returnUrl,
        cancelUrl,
      };
    } catch (error: any) {
      this.logger.error(`[PAYMENT-CREATE] ❌ Lỗi khi gọi PayOS: ${error?.message || error}`);
      // Đánh dấu đơn hàng thất bại nếu không tạo được link PayOS
      await this.prisma.payments.update({
        where: { id: payment.id },
        data: { status: 'failed' },
      });
      throw new BadRequestException(`Unable to initialize payment with PayOS: ${error?.message || 'Unknown error'}`);
    }
  }

  // =========================================================================
  // Helper: Tự động quét và cập nhật các đơn nạp pending quá hạn
  // =========================================================================
  async cleanupExpiredPayments(userId?: string) {
    // Lấy số phút hết hạn cấu hình từ .env (mặc định 15 phút)
    const expiryMinutes = Number(
      this.configService.get<number>('PAYMENT_EXPIRY_MINUTES', 15),
    );
    const expiredTimeAgo = new Date(Date.now() - expiryMinutes * 60 * 1000);

    const pendingPayments = await this.prisma.payments.findMany({
      where: {
        status: 'pending',
        created_at: {
          lt: expiredTimeAgo,
        },
        ...(userId && { user_id: userId }),
      },
      take: 50,
    });

    if (pendingPayments.length === 0) return;

    this.logger.log(
      `[PAYMENT-CLEANUP] 🧹 Đang quét ${pendingPayments.length} đơn nạp pending quá hạn (${expiryMinutes} phút)...`,
    );

    for (const payment of pendingPayments) {
      if (!payment.gateway_transaction_id) {
        await this.prisma.payments.update({
          where: { id: payment.id },
          data: { status: 'cancelled', updated_at: new Date() },
        });
        continue;
      }

      try {
        const payosOrder = await this.payOS.paymentRequests.get(
          Number(payment.gateway_transaction_id),
        );

        if (payosOrder.status === 'PAID') {
          this.logger.log(
            `[PAYMENT-CLEANUP] 🎉 Đơn #${payment.gateway_transaction_id} đã PAID trên PayOS! Cộng bù Gems...`,
          );
          await this.addPurchasedGem(payment.gateway_transaction_id);
        } else if (
          payosOrder.status === 'CANCELLED' ||
          payosOrder.status === 'EXPIRED'
        ) {
          await this.prisma.payments.update({
            where: { id: payment.id },
            data: { status: 'cancelled', updated_at: new Date() },
          });
        } else {
          // Quá 15 phút mà vẫn PENDING thì chủ động hủy trên PayOS và cập nhật DB
          try {
            await this.payOS.paymentRequests.cancel(
              Number(payment.gateway_transaction_id),
              'Top-up order expired (15 minutes)',
            );
          } catch (_) {}

          await this.prisma.payments.update({
            where: { id: payment.id },
            data: { status: 'cancelled', updated_at: new Date() },
          });
        }
      } catch (err: any) {
        // Nếu PayOS báo đơn không tồn tại hoặc lỗi, cập nhật cancelled
        await this.prisma.payments.update({
          where: { id: payment.id },
          data: { status: 'cancelled', updated_at: new Date() },
        });
      }
    }
  }

  // =========================================================================
  // 3. Internal Service: Verify Payment (Xác thực chữ ký dữ liệu Webhook từ PayOS)
  // =========================================================================
  async verifyPayment(webhookBody: any): Promise<any> {
    try {
      const verifiedData = await this.payOS.webhooks.verify(webhookBody);
      return verifiedData;
    } catch (error: any) {
      this.logger.error(`[PAYMENT-VERIFY] ❌ Chữ ký Webhook không hợp lệ: ${error?.message || error}`);
      throw new BadRequestException('Invalid PayOS webhook signature');
    }
  }

  // =========================================================================
  // 4. Internal Service: Add Purchased Gem (Cộng Gems vào ví người chơi)
  // =========================================================================
  async addPurchasedGem(orderCode: number | string, webhookData?: any) {
    const orderCodeStr = String(orderCode);
    this.logger.log(`[PAYMENT-ADD-GEM] 💎 Xử lý cộng Gems cho OrderCode: ${orderCodeStr}`);

    const payment = await this.prisma.payments.findUnique({
      where: { gateway_transaction_id: orderCodeStr },
      include: {
        users: {
          select: { id: true, username: true },
        },
      },
    });

    if (!payment) {
      this.logger.warn(`[PAYMENT-ADD-GEM] ❌ Không tìm thấy bản ghi nạp tiền với OrderCode: ${orderCodeStr}`);
      throw new NotFoundException(`Top-up order not found for code ${orderCodeStr}`);
    }

    if (payment.status === 'completed') {
      this.logger.log(`[PAYMENT-ADD-GEM] ℹ️ Đơn nạp #${orderCodeStr} đã hoàn tất trước đó (Idempotent)`);
      return {
        alreadyProcessed: true,
        payment,
      };
    }

    // Thực hiện cộng Gems & cập nhật trạng thái đơn hàng trong DB Transaction
    return this.prisma.$transaction(async (tx) => {
      // 1. Cập nhật trạng thái payment thành completed
      const updatedPayment = await tx.payments.update({
        where: { id: payment.id },
        data: {
          status: 'completed',
          updated_at: new Date(),
        },
      });

      // 2. Tự động cộng Gems vào ví người chơi
      const updatedWallet = await tx.wallets.upsert({
        where: { user_id: payment.user_id! },
        update: {
          gems: { increment: payment.gem_amount },
          updated_at: new Date(),
        },
        create: {
          user_id: payment.user_id!,
          coins: 0,
          gems: payment.gem_amount,
          updated_at: new Date(),
        },
      });

      this.logger.log(
        `[PAYMENT-ADD-GEM] 🎉 Đã cộng ${payment.gem_amount} Gems cho User ${payment.users?.username} (${payment.user_id}). Số dư mới: ${updatedWallet.gems} Gems`,
      );

      return {
        success: true,
        orderCode: orderCodeStr,
        userId: payment.user_id,
        gemsAdded: payment.gem_amount,
        newGemsBalance: updatedWallet.gems,
        payment: updatedPayment,
      };
    });
  }

  // =========================================================================
  // 5. POST /api/payments/webhook - Nhận Webhook từ PayOS
  // =========================================================================
  async handleWebhook(webhookBody: any) {
    this.logger.log(`[PAYMENT-WEBHOOK] 📩 Nhận Webhook từ PayOS`);

    // 1. Xác thực chữ ký webhook
    const verifiedData = await this.verifyPayment(webhookBody);

    // Kiểm tra xem có phải webhook test của PayOS khi đăng ký webhook URL không
    if (webhookBody.desc === 'Webhook test' || verifiedData.orderCode === 123) {
      this.logger.log(`[PAYMENT-WEBHOOK] ✅ Webhook test xác nhận thành công`);
      return { success: true, message: 'Webhook test received successfully' };
    }

    // 2. Nếu thanh toán thành công (code '00')
    if (webhookBody.code === '00') {
      const result = await this.addPurchasedGem(verifiedData.orderCode, verifiedData);
      return {
        success: true,
        message: 'Payment processed and Gems credited successfully',
        data: result,
      };
    } else {
      this.logger.warn(
        `[PAYMENT-WEBHOOK] ⚠️ Giao dịch #${verifiedData.orderCode} không thành công (Code: ${webhookBody.code})`,
      );
      // Đánh dấu đơn hàng thất bại
      await this.prisma.payments.updateMany({
        where: { gateway_transaction_id: String(verifiedData.orderCode) },
        data: { status: 'failed', updated_at: new Date() },
      });
      return { success: false, message: 'Transaction failed' };
    }
  }

  // =========================================================================
  // 6. GET /api/payments/{transactionId} - Tra cứu chi tiết đơn hàng
  // =========================================================================
  async getPaymentDetail(userId: string, transactionId: string) {
    this.logger.log(`[PAYMENT-DETAIL] 🔍 Tra cứu đơn nạp ID: ${transactionId} của User: ${userId}`);

    // Kiểm tra định dạng UUID hợp lệ trước khi query trường id (@db.Uuid)
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(transactionId);

    const payment = await this.prisma.payments.findFirst({
      where: isUuid
        ? {
            OR: [
              { id: transactionId },
              { gateway_transaction_id: transactionId },
            ],
            user_id: userId,
          }
        : {
            gateway_transaction_id: transactionId,
            user_id: userId,
          },
    });

    if (!payment) {
      throw new NotFoundException('Top-up transaction not found');
    }

    // Nếu đơn hàng vẫn ở trạng thái pending, chủ động gọi PayOS để đồng bộ
    if (payment.status === 'pending' && payment.gateway_transaction_id) {
      try {
        const payosOrder = await this.payOS.paymentRequests.get(
          Number(payment.gateway_transaction_id),
        );

        if (payosOrder.status === 'PAID') {
          this.logger.log(`[PAYMENT-DETAIL] 🔄 Phát hiện đơn #${payment.gateway_transaction_id} đã PAID trên PayOS! Kích hoạt cộng Gems ngay...`);
          await this.addPurchasedGem(payment.gateway_transaction_id);
          payment.status = 'completed';
        } else if (
          payosOrder.status === 'CANCELLED' ||
          payosOrder.status === 'EXPIRED'
        ) {
          await this.prisma.payments.update({
            where: { id: payment.id },
            data: { status: 'cancelled', updated_at: new Date() },
          });
          payment.status = 'cancelled';
        }
      } catch (err: any) {
        this.logger.debug(`Không thể đồng bộ PayOS trực tiếp: ${err?.message}`);
      }
    }

    return {
      transactionId: payment.id,
      orderCode: payment.gateway_transaction_id,
      amount: payment.amount,
      currency: payment.fiat_currency,
      gemAmount: payment.gem_amount,
      status: payment.status,
      createdAt: payment.created_at,
      updatedAt: payment.updated_at,
    };
  }

  // =========================================================================
  // 7. GET /api/payments/history - Xem lịch sử nạp tiền của người chơi
  // =========================================================================
  async getPaymentHistory(userId: string, page = 1, limit = 20) {
    this.logger.log(`[PAYMENT-HISTORY] 📜 Lấy lịch sử nạp tiền của User ID: ${userId} (Page: ${page})`);

    // Đồng bộ và dọn dẹp các đơn pending quá hạn của user này trước
    await this.cleanupExpiredPayments(userId).catch(() => {});

    const skip = (page - 1) * limit;

    const [total, payments] = await Promise.all([
      this.prisma.payments.count({ where: { user_id: userId } }),
      this.prisma.payments.findMany({
        where: { user_id: userId },
        skip,
        take: limit,
        orderBy: { created_at: 'desc' },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      data: payments.map((p) => ({
        transactionId: p.id,
        orderCode: p.gateway_transaction_id,
        amount: p.amount,
        currency: p.fiat_currency,
        gemAmount: p.gem_amount,
        status: p.status,
        createdAt: p.created_at,
        updatedAt: p.updated_at,
      })),
    };
  }

  // =========================================================================
  // 8. POST /api/payments/{orderCode}/cancel - Người chơi hoặc Admin hủy đơn nạp
  // =========================================================================
  async cancelPayment(userId: string, orderCode: string, isAdmin = false) {
    this.logger.log(`[PAYMENT-CANCEL] 🚫 Yêu cầu hủy đơn nạp #${orderCode} của User: ${userId}`);

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderCode);

    const payment = await this.prisma.payments.findFirst({
      where: isAdmin
        ? (isUuid ? { OR: [{ id: orderCode }, { gateway_transaction_id: orderCode }] } : { gateway_transaction_id: orderCode })
        : (isUuid
            ? { OR: [{ id: orderCode }, { gateway_transaction_id: orderCode }], user_id: userId }
            : { gateway_transaction_id: orderCode, user_id: userId }),
    });

    if (!payment) {
      throw new NotFoundException('Top-up order not found');
    }

    if (payment.status === 'completed') {
      throw new BadRequestException('Top-up order has already been paid successfully, cannot cancel');
    }

    if (payment.status === 'cancelled') {
      return {
        message: 'This top-up order was already cancelled',
        transactionId: payment.id,
        orderCode: payment.gateway_transaction_id,
        status: 'cancelled',
      };
    }

    if (payment.gateway_transaction_id) {
      try {
        await this.payOS.paymentRequests.cancel(
          Number(payment.gateway_transaction_id),
          'User cancelled top-up order',
        );
      } catch (err: any) {
        this.logger.warn(`Không thể hủy đơn trên PayOS (có thể đã hết hạn): ${err?.message}`);
      }
    }

    const updated = await this.prisma.payments.update({
      where: { id: payment.id },
      data: { status: 'cancelled', updated_at: new Date() },
    });

    return {
      message: 'Top-up order cancelled successfully',
      transactionId: updated.id,
      orderCode: updated.gateway_transaction_id,
      status: 'cancelled',
    };
  }

  // =========================================================================
  // Helper: Đăng ký Webhook URL với PayOS (Tùy chọn)
  // =========================================================================
  async confirmWebhookUrl(webhookUrl: string) {
    this.logger.log(`[PAYMENT-WEBHOOK-CONFIRM] 🔗 Đăng ký Webhook URL: ${webhookUrl}`);
    return this.payOS.webhooks.confirm(webhookUrl);
  }
}
