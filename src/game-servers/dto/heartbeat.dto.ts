import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class HeartbeatDto {
  @ApiPropertyOptional({
    example: 2,
    description: 'Số lượng người chơi hiện tại đang kết nối trên server',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'currentPlayers phải là số nguyên' })
  @Min(0, { message: 'currentPlayers không thể âm' })
  currentPlayers?: number;
}
