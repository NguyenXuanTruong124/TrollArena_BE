import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class SsoLoginDto {
  @ApiProperty({
    description: 'SSO ticket issued by game client (valid 60 seconds, single use)',
    example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
  })
  @IsNotEmpty({ message: 'SSO ticket cannot be empty' })
  @IsString({ message: 'SSO ticket must be a string' })
  ticket: string;
}

