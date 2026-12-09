import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export class MatchPlayerDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Player UUID',
  })
  @IsUUID('4', { message: 'userId must be a valid UUID' })
  @IsNotEmpty({ message: 'userId cannot be empty' })
  userId: string;

  @ApiProperty({
    example: 'red',
    description: 'Player team (red, blue, solo...)',
    required: false,
    default: 'red',
  })
  @IsString()
  @IsOptional()
  team?: string;
}

export class CreateMatchDto {
  @ApiProperty({
    example: 1,
    description: 'Match map ID (maps)',
    required: false,
  })
  @IsInt({ message: 'mapId must be an integer' })
  @IsOptional()
  mapId?: number;

  @ApiProperty({
    example: 'battle_royale',
    description: 'Game mode (battle_royale, deathmatch, 2v2...)',
    required: false,
    default: 'battle_royale',
  })
  @IsString()
  @IsOptional()
  gameMode?: string;

  @ApiProperty({
    type: [MatchPlayerDto],
    description: 'Players participating in the match',
    example: [
      { userId: '123e4567-e89b-12d3-a456-426614174000', team: 'red' },
      { userId: '223e4567-e89b-12d3-a456-426614174001', team: 'blue' },
    ],
  })
  @IsArray({ message: 'players must be an array of players' })
  @ValidateNested({ each: true })
  @Type(() => MatchPlayerDto)
  players: MatchPlayerDto[];
}
