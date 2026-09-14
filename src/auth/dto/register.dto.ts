import { ApiProperty } from '@nestjs/swagger';
import {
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
      'Tên đăng nhập (tối đa 50 ký tự, không chứa ký tự đặc biệt @#$%^&*!?/\\<>"\'()[]{}=+~`, khoảng trắng hoặc dấu phẩy, được chứa số và dấu chấm)',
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

  @ApiProperty({ example: '123456', description: 'Mật khẩu' })
  @IsString()
  @IsNotEmpty({ message: 'Password không được để trống' })
  @MinLength(6, { message: 'Password phải có ít nhất 6 ký tự' })
  password: string;

  @ApiProperty({
    example: 'Warrior 1',
    description: 'Tên hiển thị trong game',
    required: false,
  })
  @IsString()
  @IsOptional()
  displayName?: string;
}
