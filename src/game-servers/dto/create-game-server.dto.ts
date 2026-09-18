import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateGameServerDto {
  @ApiPropertyOptional({
    example: '192.168.1.100',
    description: 'Địa chỉ IP hoặc tên miền của máy chủ game (camelCase)',
  })
  @IsString({ message: 'ipAddress phải là chuỗi ký tự' })
  @IsOptional()
  ipAddress?: string;

  @ApiPropertyOptional({
    example: '192.168.1.100',
    description: 'Địa chỉ IP hoặc tên miền của máy chủ game (snake_case)',
  })
  @IsString({ message: 'ip_address phải là chuỗi ký tự' })
  @IsOptional()
  ip_address?: string;

  @ApiProperty({
    example: 7777,
    description: 'Cổng kết nối UDP/TCP của máy chủ game',
  })
  @IsInt({ message: 'port phải là số nguyên' })
  @Min(1, { message: 'port tối thiểu là 1' })
  @Max(65535, { message: 'port tối đa là 65535' })
  port: number;

  @ApiPropertyOptional({
    example: 'asia',
    description: 'Khu vực đặt máy chủ (asia, eu, us...)',
    default: 'asia',
  })
  @IsString({ message: 'region phải là chuỗi ký tự' })
  @IsOptional()
  region?: string;

  @ApiPropertyOptional({
    example: '1.0.0',
    description: 'Phiên bản server build tương thích (camelCase)',
  })
  @IsString({ message: 'serverVersion phải là chuỗi ký tự' })
  @IsOptional()
  serverVersion?: string;

  @ApiPropertyOptional({
    example: '1.0.0',
    description: 'Phiên bản server build tương thích (snake_case)',
  })
  @IsString({ message: 'server_version phải là chuỗi ký tự' })
  @IsOptional()
  server_version?: string;

  @ApiPropertyOptional({
    example: 'online',
    description: 'Trạng thái hoạt động của máy chủ',
    default: 'online',
    enum: ['online', 'offline', 'maintenance', 'busy'],
  })
  @IsString({ message: 'status phải là chuỗi ký tự' })
  @IsIn(['online', 'offline', 'maintenance', 'busy'], {
    message: 'status chỉ có thể là: online, offline, maintenance, busy',
  })
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({
    example: 4,
    description: 'Số người chơi tối đa có thể chứa trên máy chủ này (camelCase)',
    default: 4,
  })
  @IsInt({ message: 'maxPlayers phải là số nguyên' })
  @Min(1, { message: 'maxPlayers tối thiểu là 1' })
  @Max(100, { message: 'maxPlayers tối đa là 100' })
  @IsOptional()
  maxPlayers?: number;

  @ApiPropertyOptional({
    example: 4,
    description: 'Số người chơi tối đa có thể chứa trên máy chủ này (snake_case)',
    default: 4,
  })
  @IsInt({ message: 'max_players phải là số nguyên' })
  @Min(1, { message: 'max_players tối thiểu là 1' })
  @Max(100, { message: 'max_players tối đa là 100' })
  @IsOptional()
  max_players?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Số lượng người chơi hiện tại đang kết nối (camelCase)',
  })
  @IsInt({ message: 'currentPlayers phải là số nguyên' })
  @Min(0, { message: 'currentPlayers không thể âm' })
  @IsOptional()
  currentPlayers?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Số lượng người chơi hiện tại đang kết nối (snake_case)',
  })
  @IsInt({ message: 'current_players phải là số nguyên' })
  @Min(0, { message: 'current_players không thể âm' })
  @IsOptional()
  current_players?: number;

  @ApiPropertyOptional({ description: 'ID máy chủ nếu có gửi kèm', required: false })
  @IsOptional()
  id?: string;

  @ApiPropertyOptional({ description: 'Thời gian heartbeat cuối', required: false })
  @IsOptional()
  last_heartbeat?: any;
}
