import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsUUID } from 'class-validator';

export class PurchaseItemDto {
  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'UUID của vật phẩm muốn mua trong Shop (mở khóa vĩnh viễn)',
  })
  @IsUUID('4', { message: 'itemId phải là định dạng UUID hợp lệ' })
  @IsNotEmpty({ message: 'itemId không được để trống' })
  itemId: string;
}
