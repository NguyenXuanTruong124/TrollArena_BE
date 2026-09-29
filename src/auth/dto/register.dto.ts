import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({
    example: 'player.1',
    description:
      'Tên đăng nhập (tối đa 50 ký tự, không chứa khoảng trắng hoặc ký tự đặc biệt nguy hiểm)',
  })
  @IsString({ message: 'Username phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Username không được để trống' })
  @MinLength(3, { message: 'Username phải có ít nhất 3 ký tự' })
  @MaxLength(50, { message: 'Username không được vượt quá 50 ký tự' })
  @Matches(/^[\p{L}\p{N}._-]+$/u, {
    message:
      'Username không được chứa khoảng trắng, dấu phẩy (,) hoặc ký tự đặc biệt (@#$%^&*!?/\\<>"\'()[]{}=+~`)',
  })
  username: string;

  @ApiProperty({
    example: 'player1@gmail.com',
    description: 'Địa chỉ Email để nhận mã OTP xác thực tài khoản',
  })
  @IsEmail({}, { message: 'Định dạng email không hợp lệ' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @ApiProperty({ example: '123456', description: 'Mật khẩu (ít nhất 6 ký tự)' })
  @IsString()
  @IsNotEmpty({ message: 'Password không được để trống' })
  @MinLength(6, { message: 'Password phải có ít nhất 6 ký tự' })
  password: string;

  @ApiProperty({
    example: 'Warrior 1',
    description: 'Tên hiển thị trong game (tùy chọn)',
    required: false,
  })
  @IsString()
  @IsOptional()
  displayName?: string;
}

// Alias hỗ trợ chuẩn đặt tên RegisterUserDto
export { RegisterDto as RegisterUserDto };
