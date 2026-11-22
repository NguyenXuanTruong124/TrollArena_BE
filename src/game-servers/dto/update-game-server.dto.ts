import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CreateGameServerDto } from './create-game-server.dto';

export class UpdateGameServerDto extends PartialType(CreateGameServerDto) {
  @ApiProperty({
    example: 2,
    description: 'Current connected players count on server',
    required: false,
  })
  @IsInt({ message: 'currentPlayers must be an integer' })
  @Min(0, { message: 'currentPlayers cannot be negative' })
  @IsOptional()
  currentPlayers?: number;
}
