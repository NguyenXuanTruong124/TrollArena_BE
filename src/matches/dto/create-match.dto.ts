import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class MatchPlayerDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID của người chơi',
  })
  @IsUUID('4', { message: 'userId phải là UUID hợp lệ' })
  @IsNotEmpty({ message: 'userId không được để trống' })
  userId: string;

  @ApiProperty({
    example: 'red',
    description: 'Phe/đội của người chơi (red, blue, solo...)',
    required: false,
    default: 'red',
  })
  @IsString()
  @IsOptional()
  team?: string;
}

export class CreateMatchDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID của máy chủ game (game_servers)',
    required: false,
  })
  @IsUUID('4', { message: 'serverId phải là định dạng UUID hợp lệ' })
  @IsOptional()
  serverId?: string;

  @ApiProperty({
    example: 1,
    description: 'ID bản đồ thi đấu (maps)',
    required: false,
  })
  @IsInt({ message: 'mapId phải là số nguyên' })
  @IsOptional()
  mapId?: number;

  @ApiProperty({
    example: 'battle_royale',
    description: 'Chế độ chơi (battle_royale, deathmatch, 2v2...)',
    required: false,
    default: 'battle_royale',
  })
  @IsString()
  @IsOptional()
  gameMode?: string;

  @ApiProperty({
    type: [MatchPlayerDto],
    description: 'Danh sách người chơi tham gia trận đấu',
    example: [
      { userId: '123e4567-e89b-12d3-a456-426614174000', team: 'red' },
      { userId: '223e4567-e89b-12d3-a456-426614174001', team: 'blue' },
    ],
  })
  @IsArray({ message: 'players phải là một mảng danh sách người chơi' })
  @ValidateNested({ each: true })
  @Type(() => MatchPlayerDto)
  players: MatchPlayerDto[];
}
