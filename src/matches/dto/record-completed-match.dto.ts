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
  @ApiProperty({ description: 'ID người chơi (UUID hoặc Username / DisplayName)' })
  @IsString()
  userId: string;

  @ApiPropertyOptional({ description: 'Team (red, blue, none)', default: 'none' })
  @IsOptional()
  @IsString()
  team?: string;

  @ApiProperty({ description: 'Điểm số đạt được trong trận', example: 12 })
  @IsInt()
  score: number;

  @ApiProperty({ description: 'Thứ hạng trong trận (#1 -> #4)', example: 1 })
  @IsInt()
  rank: number;
}

export class RecordCompletedMatchDto {
  @ApiPropertyOptional({ description: 'Mã phòng (Room ID) phục vụ chống trùng lặp' })
  @IsOptional()
  @IsString()
  roomId?: string;

  @ApiPropertyOptional({ description: 'Chế độ chơi (FFA, 2V2, ...)', default: 'FFA' })
  @IsOptional()
  @IsString()
  gameMode?: string;

  @ApiPropertyOptional({ description: 'ID của Map nếu có' })
  @IsOptional()
  @IsInt()
  mapId?: number;

  @ApiPropertyOptional({ description: 'ID của Dedicated Game Server nếu có' })
  @IsOptional()
  @IsString()
  serverId?: string;

  @ApiPropertyOptional({ description: 'Thời gian bắt đầu trận đấu' })
  @IsOptional()
  startTime?: Date;

  @ApiPropertyOptional({ description: 'Thời gian kết thúc trận đấu' })
  @IsOptional()
  endTime?: Date;

  @ApiProperty({
    description: 'Danh sách kết quả người chơi trong trận',
    type: [RecordPlayerResultDto],
  })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => RecordPlayerResultDto)
  playerResults: RecordPlayerResultDto[];
}

