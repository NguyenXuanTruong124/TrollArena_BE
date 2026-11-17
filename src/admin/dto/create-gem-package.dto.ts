import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, Min } from 'class-validator';

export class CreateGemPackageDto {
  @ApiProperty({ example: 'Gói Tân Thủ', description: 'Tên gói nạp' })
  @IsString()
  @IsNotEmpty({ message: 'Tên gói nạp không được để trống' })
  name: string;

  @ApiProperty({ example: 20000, description: 'Số tiền nạp VNĐ' })
  @IsInt({ message: 'Số tiền nạp phải là số nguyên' })
  @Min(10000, { message: 'Số tiền tối thiểu là 10.000 VNĐ' })
  amount_vnd: number;

  @ApiProperty({ example: 100, description: 'Số Gems nhận được' })
  @IsInt({ message: 'Số Gems phải là số nguyên' })
  @IsPositive({ message: 'Số Gems phải lớn hơn 0' })
  gem_amount: number;

  @ApiProperty({
    example: 'Gói nạp phổ biến cho tân thủ',
    description: 'Mô tả gói nạp',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    example: true,
    description: 'Trạng thái hoạt động',
    required: false,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}
