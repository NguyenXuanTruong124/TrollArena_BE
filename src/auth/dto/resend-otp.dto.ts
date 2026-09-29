import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty } from 'class-validator';

export enum OtpType {
  REGISTER = 'register',
  RESET_PASSWORD = 'reset_password',
}

export class ResendOtpDto {
  @ApiProperty({
    example: 'player1@gmail.com',
    description: 'Địa chỉ Email cần gửi lại mã OTP',
  })
  @IsEmail({}, { message: 'Định dạng email không hợp lệ' })
  @IsNotEmpty({ message: 'Email không được để trống' })
  email: string;

  @ApiProperty({
    example: 'register',
    enum: OtpType,
    description: 'Mục đích gửi OTP: "register" (Đăng ký) hoặc "reset_password" (Quên mật khẩu)',
  })
  @IsEnum(OtpType, {
    message: 'Loại OTP phải là "register" hoặc "reset_password"',
  })
  @IsNotEmpty({ message: 'Loại OTP không được để trống' })
  type: OtpType;
}
