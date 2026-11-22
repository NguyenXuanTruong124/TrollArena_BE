import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { ShopService } from './shop.service';
import { PurchaseItemDto } from './dto/purchase-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

// ==========================================
// 1. GET /api/categories - Categories in Shop
// ==========================================
@ApiTags('Shop')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly shopService: ShopService) {}

  @Get()
  @ApiOperation({ summary: 'Get item categories' })
  @ApiResponse({ status: 200, description: 'Get categories successfully' })
  @ApiQuery({ name: 'all', required: false, type: Boolean, description: 'Get all categories including inactive ones (for Admin)' })
  getCategories(@Query('all') all?: string) {
    const isAll = all === 'true' || all === '1';
    return this.shopService.getCategories(isAll);
  }
}

// ==========================================
// 2. GET /api/items - Items for sale in Shop
// ==========================================
@ApiTags('Shop')
@Controller('items')
export class ItemsController {
  constructor(private readonly shopService: ShopService) {}

  @Get()
  @ApiOperation({ summary: 'Get items in Shop' })
  @ApiQuery({ name: 'categoryId', required: false, type: String, description: 'Filter by category UUID' })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Search by item name' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'all', required: false, type: Boolean, description: 'Get all including inactive items (for Admin)' })
  @ApiResponse({ status: 200, description: 'Get item list successfully' })
  getItems(
    @Query('categoryId') categoryId?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('all') all?: string,
  ) {
    const isAll = all === 'true' || all === '1';
    return this.shopService.getItems(
      categoryId,
      search,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      isAll,
    );
  }

  @Get(':itemId')
  @ApiOperation({ summary: 'Get Shop item detail' })
  @ApiParam({ name: 'itemId', description: 'Item UUID' })
  @ApiResponse({ status: 200, description: 'Get item detail successfully' })
  @ApiResponse({ status: 404, description: 'Item not found or discontinued' })
  getItemDetail(@Param('itemId') itemId: string) {
    return this.shopService.getItemDetail(itemId);
  }
}

// ==========================================
// 3. POST /api/shop - Purchase transactions
// ==========================================
@ApiTags('Shop')
@Controller('shop')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('user', 'admin')
@ApiBearerAuth('jwt')
export class ShopController {
  constructor(private readonly shopService: ShopService) {}

  @Post('purchase')
  @ApiOperation({ summary: 'Purchase item in Shop with Coins/Gems' })
  @ApiResponse({ status: 201, description: 'Purchased item successfully' })
  @ApiResponse({ status: 400, description: 'Insufficient balance or already owned' })
  @ApiResponse({ status: 404, description: 'Item not found' })
  purchaseItem(
    @CurrentUser() user: any,
    @Body() purchaseItemDto: PurchaseItemDto,
  ) {
    return this.shopService.purchaseItem(user.userId, purchaseItemDto);
  }

  @Get('purchases')
  @ApiOperation({ summary: 'Get personal purchase history' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Get purchase history successfully' })
  getPurchaseHistory(
    @CurrentUser() user: any,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.shopService.getPurchaseHistory(
      user.userId,
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
    );
  }
}
