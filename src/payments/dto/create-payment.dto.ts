import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsNumber,
} from 'class-validator';

export class CreatePaymentDto {
  @ApiProperty({
    description: 'Gems top-up package ID (UUID from gem_packages table)',
    example: 'd9b2d63d-a232-4e0e-9c2b-e7b8f9e12345',
  })
  @IsNotEmpty({ message: 'Please select a top-up package (packageId)' })
  @IsString()
  packageId: string;

  @ApiPropertyOptional({
    description: 'Top-up amount in VND (optional)',
    example: 20000,
  })
  @IsOptional()
  @IsNumber()
  amount?: number;

  @ApiPropertyOptional({
    description: 'Redirect URL on payment success (Optional, default from .env)',
    example: 'https://truongnguyen.me/successfulpayment',
  })
  @IsOptional()
  @IsString()
  returnUrl?: string;

  @ApiPropertyOptional({
    description: 'Redirect URL on payment cancellation (Optional, default from .env)',
    example: 'https://truongnguyen.me/payment/cancel',
  })
  @IsOptional()
  @IsString()
  cancelUrl?: string;
}

export class WebhookPaymentDto {
  @ApiProperty({ description: 'Result code (00 is success)' })
  code: string;

  @ApiProperty({ description: 'Description' })
  desc: string;

  @ApiProperty({ description: 'Processing status' })
  success: boolean;

  @ApiProperty({ description: 'Transaction data' })
  data: any;

  @ApiProperty({ description: 'SHA-256 digital signature to verify data' })
  signature: string;
}
