import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CreateGameServerDto } from './create-game-server.dto';

export class UpdateGameServerDto extends PartialType(CreateGameServerDto) {
  @ApiProperty({
    example: 2,
    description: 'Số lượng người chơi hiện tại đang kết nối trên server',
    required: false,
  })
  @IsInt({ message: 'currentPlayers phải là số nguyên' })
  @Min(0, { message: 'currentPlayers không thể âm' })
  @IsOptional()
  currentPlayers?: number;
}
