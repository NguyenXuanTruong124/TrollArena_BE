import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsNumber,
  Min,
} from 'class-validator';

export class CreatePaymentDto {
  @ApiPropertyOptional({
    description: 'Mã gói nạp Gems (vd: GEM_50, GEM_110, GEM_300, GEM_650, GEM_1400, GEM_4000)',
    example: 'GEM_110',
  })
  @IsOptional()
  @IsString()
  packageId?: string;

  @ApiPropertyOptional({
    description: 'Số tiền VND nạp tùy chọn (tối thiểu 10.000đ). Nếu đã truyền packageId thì có thể bỏ trống trường này.',
    example: 20000,
    minimum: 10000,
  })
  @IsOptional()
  @IsNumber()
  @Min(10000, { message: 'Số tiền nạp tối thiểu là 10.000 VNĐ' })
  amount?: number;

  @ApiPropertyOptional({
    description: 'URL chuyển hướng khi thanh toán thành công (Tùy chọn, mặc định lấy từ .env)',
    example: 'https://truongnguyen.me/successfulpayment',
  })
  @IsOptional()
  @IsString()
  returnUrl?: string;

  @ApiPropertyOptional({
    description: 'URL chuyển hướng khi hủy thanh toán (Tùy chọn, mặc định lấy từ .env)',
    example: 'https://truongnguyen.me/payment/cancel',
  })
  @IsOptional()
  @IsString()
  cancelUrl?: string;
}

export class WebhookPaymentDto {
  @ApiProperty({ description: 'Mã kết quả (00 là thành công)' })
  code: string;

  @ApiProperty({ description: 'Mô tả' })
  desc: string;

  @ApiProperty({ description: 'Trạng thái xử lý' })
  success: boolean;

  @ApiProperty({ description: 'Dữ liệu giao dịch' })
  data: any;

  @ApiProperty({ description: 'Chữ ký số SHA-256 để xác thực dữ liệu' })
  signature: string;
}
