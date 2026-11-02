import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class EquipItemDto {
  @ApiProperty({
    example: 'ce3a7e42-f605-4d30-b003-da7208d31ef7 hoặc reiny_santa',
    description: 'UUID hoặc tên mã của vật phẩm trong kho đồ muốn trang bị hoặc gỡ',
  })
  @IsString({ message: 'itemId phải là chuỗi ký tự hợp lệ' })
  @IsNotEmpty({ message: 'itemId không được để trống' })
  itemId: string;
}
