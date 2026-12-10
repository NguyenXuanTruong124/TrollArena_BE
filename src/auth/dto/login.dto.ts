import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Matches,
} from 'class-validator';

export class LoginDto {
  @ApiProperty({
    example: 'player.1',
    description:
      'Username (max 50 chars, no special characters like @#$%^&*!?/\\<>"\'()[]{}=+~`, whitespace, or commas; digits and dots allowed)',
  })
  @IsString({ message: 'Username must be a string' })
  @IsNotEmpty({ message: 'Username cannot be empty' })
  @MaxLength(50, { message: 'Username must not exceed 50 characters' })
  @Matches(/^[\p{L}\p{N}._-]+$/u, {
    message:
      'Username must not contain whitespace, commas (,), or special characters (@#$%^&*!?/\\<>"\'()[]{}=+~`)',
  })
  username: string;

  @ApiProperty({ example: '123456', description: 'Password' })
  @IsString()
  @IsNotEmpty({ message: 'Password cannot be empty' })
  password: string;

  @ApiPropertyOptional({
    example: 'game',
    description: 'Client platform type (game | web). Default: game',
    default: 'game',
  })
  @IsOptional()
  @IsString()
  clientType?: string;
}
