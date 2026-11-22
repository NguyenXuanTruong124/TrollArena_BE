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
    description: 'Game server IP address or domain (camelCase)',
  })
  @IsString({ message: 'ipAddress must be a string' })
  @IsOptional()
  ipAddress?: string;

  @ApiPropertyOptional({
    example: '192.168.1.100',
    description: 'Game server IP address or domain (snake_case)',
  })
  @IsString({ message: 'ip_address must be a string' })
  @IsOptional()
  ip_address?: string;

  @ApiProperty({
    example: 7777,
    description: 'Game server UDP/TCP port',
  })
  @IsInt({ message: 'port must be an integer' })
  @Min(1, { message: 'port must be at least 1' })
  @Max(65535, { message: 'port must not exceed 65535' })
  port: number;

  @ApiPropertyOptional({
    example: 'asia',
    description: 'Server region (asia, eu, us...)',
    default: 'asia',
  })
  @IsString({ message: 'region must be a string' })
  @IsOptional()
  region?: string;

  @ApiPropertyOptional({
    example: '1.0.0',
    description: 'Compatible server build version (camelCase)',
  })
  @IsString({ message: 'serverVersion must be a string' })
  @IsOptional()
  serverVersion?: string;

  @ApiPropertyOptional({
    example: '1.0.0',
    description: 'Compatible server build version (snake_case)',
  })
  @IsString({ message: 'server_version must be a string' })
  @IsOptional()
  server_version?: string;

  @ApiPropertyOptional({
    example: 'online',
    description: 'Server status',
    default: 'online',
    enum: ['online', 'offline', 'maintenance', 'busy'],
  })
  @IsString({ message: 'status must be a string' })
  @IsIn(['online', 'offline', 'maintenance', 'busy'], {
    message: 'status must be: online, offline, maintenance, busy',
  })
  @IsOptional()
  status?: string;

  @ApiPropertyOptional({
    example: 4,
    description: 'Maximum player capacity on this server (camelCase)',
    default: 4,
  })
  @IsInt({ message: 'maxPlayers must be an integer' })
  @Min(1, { message: 'maxPlayers must be at least 1' })
  @Max(100, { message: 'maxPlayers must not exceed 100' })
  @IsOptional()
  maxPlayers?: number;

  @ApiPropertyOptional({
    example: 4,
    description: 'Maximum player capacity on this server (snake_case)',
    default: 4,
  })
  @IsInt({ message: 'max_players must be an integer' })
  @Min(1, { message: 'max_players must be at least 1' })
  @Max(100, { message: 'max_players must not exceed 100' })
  @IsOptional()
  max_players?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Current connected players count (camelCase)',
  })
  @IsInt({ message: 'currentPlayers must be an integer' })
  @Min(0, { message: 'currentPlayers cannot be negative' })
  @IsOptional()
  currentPlayers?: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Current connected players count (snake_case)',
  })
  @IsInt({ message: 'current_players must be an integer' })
  @Min(0, { message: 'current_players cannot be negative' })
  @IsOptional()
  current_players?: number;

  @ApiPropertyOptional({ description: 'Server ID if provided', required: false })
  @IsOptional()
  id?: string;

  @ApiPropertyOptional({ description: 'Timestamp of last heartbeat', required: false })
  @IsOptional()
  last_heartbeat?: any;
}
