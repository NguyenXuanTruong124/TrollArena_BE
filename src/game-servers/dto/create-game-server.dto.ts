import { ApiProperty } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateGameServerDto {
  @ApiProperty({
    example: '192.168.1.100',
    description: 'Địa chỉ IP hoặc tên miền của máy chủ game',
  })
  @IsString({ message: 'ipAddress phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'ipAddress không được để trống' })
  ipAddress: string;

  @ApiProperty({
    example: 7777,
    description: 'Cổng kết nối UDP/TCP của máy chủ game',
  })
  @IsInt({ message: 'port phải là số nguyên' })
  @Min(1, { message: 'port tối thiểu là 1' })
  @Max(65535, { message: 'port tối đa là 65535' })
  port: number;

  @ApiProperty({
    example: 'asia',
    description: 'Khu vực đặt máy chủ (asia, eu, us...)',
    required: false,
    default: 'asia',
  })
  @IsString({ message: 'region phải là chuỗi ký tự' })
  @IsOptional()
  region?: string;

  @ApiProperty({
    example: '1.0.0',
    description: 'Phiên bản server build tương thích',
  })
  @IsString({ message: 'serverVersion phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'serverVersion không được để trống' })
  serverVersion: string;

  @ApiProperty({
    example: 'online',
    description: 'Trạng thái hoạt động của máy chủ',
    required: false,
    default: 'online',
    enum: ['online', 'offline', 'maintenance', 'busy'],
  })
  @IsString({ message: 'status phải là chuỗi ký tự' })
  @IsIn(['online', 'offline', 'maintenance', 'busy'], {
    message: 'status chỉ có thể là: online, offline, maintenance, busy',
  })
  @IsOptional()
  status?: string;

  @ApiProperty({
    example: 4,
    description: 'Số người chơi tối đa có thể chứa trên máy chủ này',
    required: false,
    default: 4,
  })
  @IsInt({ message: 'maxPlayers phải là số nguyên' })
  @Min(1, { message: 'maxPlayers tối thiểu là 1' })
  @Max(100, { message: 'maxPlayers tối đa là 100' })
  @IsOptional()
  maxPlayers?: number;
}
