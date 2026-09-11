import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class CreateExampleDto {
  @ApiProperty({ description: 'Tên ví dụ', example: 'Ví dụ 1' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ description: 'Mô tả chi tiết', example: 'Mô tả mẫu', required: false })
  @IsString()
  @IsOptional()
  description?: string;
}
