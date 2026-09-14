import { ApiProperty } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'player.1',
    description:
      'Tên đăng nhập (tối đa 50 ký tự, không chứa ký tự đặc biệt @#$%^&*!?/\\<>"\'()[]{}=+~`, khoảng trắng hoặc dấu phẩy, được chứa số và dấu chấm)',
  })
  @IsString({ message: 'Username phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'Username không được để trống' })
  @MaxLength(50, { message: 'Username không được vượt quá 50 ký tự' })
  @Matches(/^[\p{L}\p{N}._-]+$/u, {
    message:
      'Username không được chứa khoảng trắng, dấu phẩy (,) hoặc ký tự đặc biệt (@#$%^&*!?/\\<>"\'()[]{}=+~`)',
  })
  username: string;

  @ApiProperty({ example: '123456', description: 'Mật khẩu' })
  @IsString()
  @IsNotEmpty({ message: 'Password không được để trống' })
  password: string;
}
