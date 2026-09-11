import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateItemDto {
  @ApiProperty({ example: 'Golden Troll Hammer', description: 'Tên vật phẩm' })
  @IsString()
  @IsNotEmpty({ message: 'Tên vật phẩm không được để trống' })
  name: string;

  @ApiProperty({ example: 1, description: 'ID danh mục (category)', required: false })
  @IsInt()
  @IsOptional()
  categoryId?: number;

  @ApiProperty({
    example: 'weapon',
    description: 'Loại vật phẩm (weapon, skin, emote, consumable...)',
    required: false,
    default: 'weapon',
  })
  @IsString()
  @IsOptional()
  itemType?: string;

  @ApiProperty({ example: 500, description: 'Giá tiền' })
  @IsInt()
  @Min(0, { message: 'Giá tiền phải lớn hơn hoặc bằng 0' })
  price: number;

  @ApiProperty({
    example: 'coins',
    description: 'Loại tiền thanh toán (coins hoặc gems)',
    required: false,
    default: 'coins',
    enum: ['coins', 'gems'],
  })
  @IsString()
  @IsOptional()
  @IsIn(['coins', 'gems'], { message: 'currencyType chỉ có thể là coins hoặc gems' })
  currencyType?: string;

  @ApiProperty({
    example: true,
    description: 'Trạng thái mở bán',
    required: false,
    default: true,
  })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
