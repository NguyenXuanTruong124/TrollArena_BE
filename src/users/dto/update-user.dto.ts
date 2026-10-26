import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({
    example: 'TrollKing99',
    description: 'Tên hiển thị mới trong game',
  })
  @IsString()
  @IsOptional()
  @MinLength(2, { message: 'Tên hiển thị phải có ít nhất 2 ký tự' })
  @MaxLength(50, { message: 'Tên hiển thị không được vượt quá 50 ký tự' })
  displayName?: string;

  @ApiPropertyOptional({
    example: 'player1@gmail.com',
    description: 'Địa chỉ Email để liên kết khôi phục tài khoản',
  })
  @IsEmail({}, { message: 'Định dạng email không hợp lệ' })
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({
    example: 'avatar_01',
    description: 'Mã định danh avatar của người chơi',
  })
  @IsString()
  @IsOptional()
  avatar?: string;
}
