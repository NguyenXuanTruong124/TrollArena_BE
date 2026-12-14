import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class UpdateUserDto {
  @ApiPropertyOptional({
    example: 'TrollKing99',
    description: 'New display name in game',
  })
  @IsString()
  @IsOptional()
  @MinLength(2, { message: 'Display name must have at least 2 characters' })
  @MaxLength(50, { message: 'Display name must not exceed 50 characters' })
  displayName?: string;

  @ApiPropertyOptional({
    example: 'player1@gmail.com',
    description: 'Email address linked to account recovery',
  })
  @IsEmail({}, { message: 'Invalid email format' })
  @IsOptional()
  email?: string;

  @ApiPropertyOptional({
    example: 'avatar_01',
    description: 'Avatar identifier of player',
  })
  @IsString()
  @IsOptional()
  avatar?: string;
}
