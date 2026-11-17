import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsNumber,
} from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({
    description: 'ID gói nạp Gems (UUID từ bảng gem_packages)',
    example: 'd9b2d63d-a232-4e0e-9c2b-e7b8f9e12345',
  })
  @IsNotEmpty({ message: 'Vui lòng chọn gói nạp (packageId)' })
  @IsString()
  packageId: string;

  @ApiPropertyOptional({
    description: 'Số tiền VND nạp (tùy chọn)',
    example: 20000,
  })
  @IsOptional()
  @IsNumber()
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
