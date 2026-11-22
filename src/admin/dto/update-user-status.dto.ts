import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({
    example: 'InActive',
    description: 'User account status',
    enum: ['Active', 'InActive'],
  })
  @IsString()
  @IsNotEmpty({ message: 'Status cannot be empty' })
  @IsIn(['Active', 'InActive', 'active', 'inactive'], {
    message: 'Status can only be Active or InActive',
  })
  status: string;
}
