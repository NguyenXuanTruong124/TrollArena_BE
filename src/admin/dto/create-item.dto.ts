import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateItemDto {
  @ApiProperty({ example: 'Golden Troll Hammer', description: 'Item name' })
  @IsString()
  @IsNotEmpty({ message: 'Item name cannot be empty' })
  name: string;

  @ApiProperty({
    example: '123e4567-e89b-12d3-a456-426614174000',
    description: 'Category UUID',
    required: false,
  })
  @IsUUID('4', { message: 'categoryId must be a valid UUID format' })
  @IsOptional()
  categoryId?: string;

  @ApiProperty({ example: 500, description: 'Price' })
  @IsInt()
  @Min(0, { message: 'Price must be greater than or equal to 0' })
  price: number;

  @ApiProperty({
    example: 'coins',
    description: 'Currency type (coins or gems)',
    required: false,
    default: 'coins',
    enum: ['coins', 'gems'],
  })
  @IsString()
  @IsOptional()
  @IsIn(['coins', 'gems'], { message: 'currencyType can only be coins or gems' })
  currencyType?: string;

  @ApiProperty({
    example: true,
    description: 'Active status for sale',
    required: false,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
