import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class PurchaseItemDto {
  @ApiProperty({
    example: 'ce3a7e42-f605-4d30-b003-da7208d31ef7 or reiny_santa',
    description: 'UUID or code name of the item to purchase in Shop',
  })
  @IsString({ message: 'itemId must be a valid string' })
  @IsNotEmpty({ message: 'itemId cannot be empty' })
  itemId: string;
}
