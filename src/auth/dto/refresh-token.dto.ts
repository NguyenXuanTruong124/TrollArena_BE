import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class RefreshTokenDto {
  @ApiProperty({
    example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
    description: 'Refresh Token received upon login',
  })
  @IsString()
  @IsNotEmpty({ message: 'Refresh token cannot be empty' })
  refreshToken: string;
}
