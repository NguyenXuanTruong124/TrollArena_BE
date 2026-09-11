import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateUserDto {
  @ApiProperty({
    example: 'TrollKing99',
    description: 'Tên hiển thị mới trong game',
    required: false,
  })
  @IsString()
  @IsOptional()
  @MinLength(2, { message: 'Tên hiển thị phải có ít nhất 2 ký tự' })
  @MaxLength(50, { message: 'Tên hiển thị không được vượt quá 50 ký tự' })
  displayName?: string;
}
