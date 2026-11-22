import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
  Matches,
} from 'class-validator';

export class RegisterDto {
  @ApiProperty({
    example: 'player.1',
    description:
      'Username (max 50 chars, no spaces or dangerous special characters)',
  })
  @IsString({ message: 'Username must be a string' })
  @IsNotEmpty({ message: 'Username cannot be empty' })
  @MinLength(3, { message: 'Username must have at least 3 characters' })
  @MaxLength(50, { message: 'Username must not exceed 50 characters' })
  @Matches(/^[\p{L}\p{N}._-]+$/u, {
    message:
      'Username must not contain whitespace, commas (,), or special characters (@#$%^&*!?/\\<>"\'()[]{}=+~`)',
  })
  username: string;

  @ApiProperty({
    example: 'player1@gmail.com',
    description: 'Email address to receive OTP code for account verification',
  })
  @IsEmail({}, { message: 'Invalid email format' })
  @IsNotEmpty({ message: 'Email cannot be empty' })
  email: string;

  @ApiProperty({ example: '123456', description: 'Password (at least 6 characters)' })
  @IsString()
  @IsNotEmpty({ message: 'Password cannot be empty' })
  @MinLength(6, { message: 'Password must be at least 6 characters' })
  password: string;

  @ApiProperty({
    example: 'Warrior 1',
    description: 'Display name in game (optional)',
    required: false,
  })
  @IsString()
  @IsOptional()
  displayName?: string;
}

// Alias to support RegisterUserDto naming standard
export { RegisterDto as RegisterUserDto };
