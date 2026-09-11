import { Module } from '@nestjs/common';
import {
  CategoriesController,
  ItemsController,
  ShopController,
} from './shop.controller';
import { ShopService } from './shop.service';

@Module({
  controllers: [CategoriesController, ItemsController, ShopController],
  providers: [ShopService],
  exports: [ShopService],
})
export class ShopModule {}
