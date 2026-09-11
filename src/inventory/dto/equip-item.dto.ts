import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class EquipItemDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID của vật phẩm trong kho đồ muốn trang bị hoặc gỡ',
  })
  @IsUUID('4', { message: 'itemId phải là định dạng UUID hợp lệ' })
  @IsNotEmpty({ message: 'itemId không được để trống' })
  itemId: string;
}
