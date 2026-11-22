import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @ApiProperty({ example: '123456', description: 'Current password' })
  @IsString()
  @IsNotEmpty({ message: 'Old password cannot be empty' })
  oldPassword: string;

  @ApiProperty({ example: 'newPassword123', description: 'New password' })
  @IsString()
  @IsNotEmpty({ message: 'New password cannot be empty' })
  @MinLength(6, { message: 'New password must be at least 6 characters' })
  newPassword: string;

  @ApiProperty({ example: 'newPassword123', description: 'Confirm new password' })
  @IsString()
  @IsNotEmpty({ message: 'Confirm new password cannot be empty' })
  @MinLength(6, { message: 'Confirm new password must be at least 6 characters' })
  confirmNewPassword: string;
}
