import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateMapDto {
  @ApiProperty({
    example: 'MAP_ARENA_01',
    description: 'Unique map identifier code (used in Unity)',
  })
  @IsString({ message: 'code must be a string' })
  @IsNotEmpty({ message: 'code cannot be empty' })
  code: string;

  @ApiProperty({
    example: 'Ancient Troll Arena',
    description: 'Map display name',
  })
  @IsString({ message: 'name must be a string' })
  @IsNotEmpty({ message: 'name cannot be empty' })
  name: string;

  @ApiProperty({
    example: '4-player combat arena with obstacle spike traps',
    description: 'Detailed map description',
    required: false,
  })
  @IsString({ message: 'description must be a string' })
  @IsOptional()
  description?: string;

  @ApiProperty({
    example: 4,
    description: 'Maximum players per match on this map',
    required: false,
    default: 4,
  })
  @IsInt({ message: 'maxPlayers must be an integer' })
  @Min(2, { message: 'maxPlayers must be at least 2' })
  @Max(100, { message: 'maxPlayers must not exceed 100' })
  @IsOptional()
  maxPlayers?: number;

  @ApiProperty({
    example: true,
    description: 'Operating status (allow creating matches on this map)',
    required: false,
    default: true,
  })
  @IsBoolean({ message: 'isActive must be a boolean (true/false)' })
  @IsOptional()
  isActive?: boolean;
}
