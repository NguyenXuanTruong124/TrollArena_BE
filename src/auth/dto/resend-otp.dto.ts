import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty } from 'class-validator';

export enum OtpType {
  REGISTER = 'register',
  RESET_PASSWORD = 'reset_password',
}

export class ResendOtpDto {
  @ApiProperty({
    example: 'player1@gmail.com',
    description: 'Email address to resend OTP code',
  })
  @IsEmail({}, { message: 'Invalid email format' })
  @IsNotEmpty({ message: 'Email cannot be empty' })
  email: string;

  @ApiProperty({
    example: 'register',
    enum: OtpType,
    description: 'Purpose of OTP: "register" (Registration) or "reset_password" (Forgot Password)',
  })
  @IsEnum(OtpType, {
    message: 'OTP type must be "register" or "reset_password"',
  })
  @IsNotEmpty({ message: 'OTP type cannot be empty' })
  type: OtpType;
}
