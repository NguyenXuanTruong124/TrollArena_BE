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
    description: 'Mã định danh duy nhất của bản đồ (Code dùng trong Unity)',
  })
  @IsString({ message: 'code phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'code không được để trống' })
  code: string;

  @ApiProperty({
    example: 'Đấu trường Troll Cổ Đại',
    description: 'Tên hiển thị của bản đồ',
  })
  @IsString({ message: 'name phải là chuỗi ký tự' })
  @IsNotEmpty({ message: 'name không được để trống' })
  name: string;

  @ApiProperty({
    example: 'Bản đồ chiến đấu 4 người chơi với nhiều chướng ngại vật bẫy gai',
    description: 'Mô tả chi tiết bản đồ',
    required: false,
  })
  @IsString({ message: 'description phải là chuỗi ký tự' })
  @IsOptional()
  description?: string;

  @ApiProperty({
    example: 4,
    description: 'Số người chơi tối đa trong 1 trận trên bản đồ này',
    required: false,
    default: 4,
  })
  @IsInt({ message: 'maxPlayers phải là số nguyên' })
  @Min(2, { message: 'maxPlayers tối thiểu là 2' })
  @Max(100, { message: 'maxPlayers tối đa là 100' })
  @IsOptional()
  maxPlayers?: number;

  @ApiProperty({
    example: true,
    description: 'Trạng thái hoạt động (cho phép tạo trận trên map này hay không)',
    required: false,
    default: true,
  })
  @IsBoolean({ message: 'isActive phải là kiểu boolean (true/false)' })
  @IsOptional()
  isActive?: boolean;
}
