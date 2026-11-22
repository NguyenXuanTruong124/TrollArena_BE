import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsPositive, IsString, Min } from 'class-validator';

export class CreateGemPackageDto {
  @ApiProperty({ example: 'Starter Pack', description: 'Package name' })
  @IsString()
  @IsNotEmpty({ message: 'Package name cannot be empty' })
  name: string;

  @ApiProperty({ example: 20000, description: 'Top-up amount (VND)' })
  @IsInt({ message: 'Top-up amount must be an integer' })
  @Min(10000, { message: 'Minimum top-up amount is 10,000 VND' })
  amount_vnd: number;

  @ApiProperty({ example: 100, description: 'Gems credited' })
  @IsInt({ message: 'Gems amount must be an integer' })
  @IsPositive({ message: 'Gems amount must be greater than 0' })
  gem_amount: number;

  @ApiProperty({
    example: 'Popular starter package for beginners',
    description: 'Package description',
    required: false,
  })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({
    example: true,
    description: 'Active status',
    required: false,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  is_active?: boolean;
}
