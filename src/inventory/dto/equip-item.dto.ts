import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class EquipItemDto {
  @ApiProperty({
    example: 'ce3a7e42-f605-4d30-b003-da7208d31ef7 or reiny_santa',
    description: 'UUID or code name of the inventory item to equip or unequip',
  })
  @IsString({ message: 'itemId must be a valid string' })
  @IsNotEmpty({ message: 'itemId cannot be empty' })
  itemId: string;
}
