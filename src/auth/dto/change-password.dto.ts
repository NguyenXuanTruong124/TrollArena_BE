import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: '123456', description: 'Mật khẩu hiện tại' })
  @IsString()
  @IsNotEmpty({ message: 'Mật khẩu cũ không được để trống' })
  oldPassword: string;

  @ApiProperty({ example: 'newPassword123', description: 'Mật khẩu mới' })
  @IsString()
  @IsNotEmpty({ message: 'Mật khẩu mới không được để trống' })
  @MinLength(6, { message: 'Mật khẩu mới phải có ít nhất 6 ký tự' })
  newPassword: string;

  @ApiProperty({ example: 'newPassword123', description: 'Xác nhận lại mật khẩu mới' })
  @IsString()
  @IsNotEmpty({ message: 'Xác nhận mật khẩu mới không được để trống' })
  @MinLength(6, { message: 'Xác nhận mật khẩu mới phải có ít nhất 6 ký tự' })
  confirmNewPassword: string;
}
