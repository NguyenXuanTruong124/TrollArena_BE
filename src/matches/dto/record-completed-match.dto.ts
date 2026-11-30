import {
  IsString,
  IsOptional,
  IsInt,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RecordPlayerResultDto {
  @ApiProperty({ description: 'Player ID (UUID or Username / DisplayName)' })
  @IsString()
  userId: string;

  @ApiPropertyOptional({ description: 'Team (red, blue, none)', default: 'none' })
  @IsOptional()
  @IsString()
  team?: string;

  @ApiProperty({ description: 'Score achieved in match', example: 12 })
  @IsInt()
  score: number;

  @ApiProperty({ description: 'Rank in match (#1 -> #4)', example: 1 })
  @IsInt()
  rank: number;

  @ApiPropertyOptional({ description: 'Reward Coins amount override (if 0 e.g. player left early, receives 0 coins)', example: 0 })
  @IsOptional()
  @IsInt()
  rewardCoins?: number;
}

export class RecordCompletedMatchDto {
  @ApiPropertyOptional({ description: 'Unique match session ID for absolute deduplication', example: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11' })
  @IsOptional()
  @IsString()
  sessionId?: string;

  @ApiPropertyOptional({ description: 'Room ID' })
  @IsOptional()
  @IsString()
  roomId?: string;

  @ApiPropertyOptional({ description: 'Game mode (FFA, 2V2, ...)', default: 'FFA' })
  @IsOptional()
  @IsString()
  gameMode?: string;

  @ApiPropertyOptional({ description: 'Map ID if available' })
  @IsOptional()
  @IsInt()
  mapId?: number;

  @ApiPropertyOptional({ description: 'Dedicated Game Server ID if available' })
  @IsOptional()
  @IsString()
  serverId?: string;

  @ApiPropertyOptional({ description: 'Match start timestamp' })
  @IsOptional()
  startTime?: Date;

  @ApiPropertyOptional({ description: 'Match end timestamp' })
  @IsOptional()
  endTime?: Date;

  @ApiPropertyOptional({ description: 'Thời lượng trận đấu tính bằng giây' })
  @IsOptional()
  @IsInt()
  durationSeconds?: number;

  @ApiProperty({
    description: 'Danh sách kết quả người chơi trong trận',
    type: [RecordPlayerResultDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordPlayerResultDto)
  playerResults: RecordPlayerResultDto[];
}

