import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class HeartbeatDto {
  @ApiPropertyOptional({
    example: 2,
    description: 'Current connected players count on server',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'currentPlayers must be an integer' })
  @Min(0, { message: 'currentPlayers cannot be negative' })
  currentPlayers?: number;
}
