import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class PlayerResultDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Player UUID',
  })
  @IsUUID('4', { message: 'userId must be a valid UUID' })
  @IsNotEmpty({ message: 'userId cannot be empty' })
  userId: string;

  @ApiProperty({
    example: 1500,
    description: 'Player score in match',
    default: 0,
  })
  @IsInt({ message: 'score must be an integer' })
  score: number;

  @ApiProperty({
    example: 1,
    description: 'Position ranking (Rank 1, 2, 3...)',
    required: false,
  })
  @IsInt({ message: 'rank must be an integer' })
  @Min(1, { message: 'rank must be at least 1' })
  @IsOptional()
  rank?: number;

  @ApiProperty({
    example: 100,
    description: 'Reward Coins amount (if omitted, system automatically calculates by rank/score)',
    required: false,
  })
  @IsInt({ message: 'rewardCoins must be an integer' })
  @Min(0, { message: 'rewardCoins cannot be negative' })
  @IsOptional()
  rewardCoins?: number;
}

export class SubmitMatchResultDto {
  @ApiProperty({
    example: 'completed',
    description: 'Match status after conclusion (completed, cancelled...)',
    required: false,
    default: 'completed',
  })
  @IsString()
  @IsOptional()
  status?: string;

  @ApiProperty({
    type: [PlayerResultDto],
    description: 'Bảng kết quả của các người chơi trong trận đấu',
    example: [
      {
        userId: '123e4567-e89b-12d3-a456-426614174000',
        score: 1500,
        rank: 1,
        rewardCoins: 100,
      },
      {
        userId: '223e4567-e89b-12d3-a456-426614174001',
        score: 800,
        rank: 2,
        rewardCoins: 50,
      },
    ],
  })
  @IsArray({ message: 'playerResults phải là mảng danh sách kết quả' })
  @ValidateNested({ each: true })
  @Type(() => PlayerResultDto)
  playerResults: PlayerResultDto[];
}
