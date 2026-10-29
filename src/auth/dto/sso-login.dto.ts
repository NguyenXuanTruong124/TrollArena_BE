import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class SsoLoginDto {
  @ApiProperty({
    description: 'Mã vé SSO được cấp từ Game client (hạn 60 giây, dùng 1 lần)',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsNotEmpty({ message: 'Mã vé SSO không được để trống' })
  @IsString({ message: 'Mã vé SSO phải là chuỗi' })
  ticket: string;
}

