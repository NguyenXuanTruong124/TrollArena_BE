import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNotEmpty, IsString } from 'class-validator';

export class UpdateUserStatusDto {
  @ApiProperty({
    example: 'InActive',
    description: 'Trạng thái tài khoản người chơi',
    enum: ['Active', 'InActive'],
  })
  @IsString()
  @IsNotEmpty({ message: 'Trạng thái không được để trống' })
  @IsIn(['Active', 'InActive', 'active', 'inactive'], {
    message: 'Trạng thái chỉ có thể là: Active hoặc InActive',
  })
  status: string;
}
