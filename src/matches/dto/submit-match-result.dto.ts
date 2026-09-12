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
    description: 'UUID của người chơi',
  })
  @IsUUID('4', { message: 'userId phải là UUID hợp lệ' })
  @IsNotEmpty({ message: 'userId không được để trống' })
  userId: string;

  @ApiProperty({
    example: 1500,
    description: 'Điểm số của người chơi trong trận đấu',
    default: 0,
  })
  @IsInt({ message: 'score phải là số nguyên' })
  score: number;

  @ApiProperty({
    example: 1,
    description: 'Hạng xếp vị trí (Rank 1, 2, 3...)',
    required: false,
  })
  @IsInt({ message: 'rank phải là số nguyên' })
  @Min(1, { message: 'rank tối thiểu là 1' })
  @IsOptional()
  rank?: number;

  @ApiProperty({
    example: 100,
    description: 'Số tiền Coins thưởng (nếu không truyền hệ thống sẽ tự động tính theo rank/score)',
    required: false,
  })
  @IsInt({ message: 'rewardCoins phải là số nguyên' })
  @Min(0, { message: 'rewardCoins tối thiểu là 0' })
  @IsOptional()
  rewardCoins?: number;
}

export class SubmitMatchResultDto {
  @ApiProperty({
    example: 'completed',
    description: 'Trạng thái trận đấu sau khi kết thúc (completed, cancelled...)',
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
