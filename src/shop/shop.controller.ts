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
// 1. GET /api/categories - Danh mục trong Shop
// ==========================================
@ApiTags('Shop')
@Controller('categories')
export class CategoriesController {
  constructor(private readonly shopService: ShopService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách danh mục vật phẩm (Get Categories)' })
  @ApiResponse({ status: 200, description: 'Lấy danh mục thành công' })
  @ApiQuery({ name: 'all', required: false, type: Boolean, description: 'Lấy tất cả danh mục bao gồm cả danh mục ẩn (cho Admin)' })
  getCategories(@Query('all') all?: string) {
    const isAll = all === 'true' || all === '1';
    return this.shopService.getCategories(isAll);
  }
}

// ==========================================
// 2. GET /api/items - Vật phẩm bán trong Shop
// ==========================================
@ApiTags('Shop')
@Controller('items')
export class ItemsController {
  constructor(private readonly shopService: ShopService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách vật phẩm trong Shop (Get Shop Items)' })
  @ApiQuery({ name: 'categoryId', required: false, type: String, description: 'Lọc theo UUID danh mục' })
  @ApiQuery({ name: 'search', required: false, type: String, description: 'Tìm theo tên vật phẩm' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'all', required: false, type: Boolean, description: 'Lấy tất cả bao gồm vật phẩm đã ẩn (cho Admin)' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách vật phẩm thành công' })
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
  @ApiOperation({ summary: 'Xem chi tiết vật phẩm trong Shop (Get Item Detail)' })
  @ApiParam({ name: 'itemId', description: 'UUID của vật phẩm' })
  @ApiResponse({ status: 200, description: 'Lấy chi tiết vật phẩm thành công' })
  @ApiResponse({ status: 404, description: 'Vật phẩm không tồn tại hoặc ngừng bán' })
  getItemDetail(@Param('itemId') itemId: string) {
    return this.shopService.getItemDetail(itemId);
  }
}

// ==========================================
// 3. POST /api/shop - Giao dịch mua vật phẩm
// ==========================================
@ApiTags('Shop')
@Controller('shop')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('user', 'admin')
@ApiBearerAuth('jwt')
export class ShopController {
  constructor(private readonly shopService: ShopService) {}

  @Post('purchase')
  @ApiOperation({ summary: 'Mua vật phẩm trong Shop bằng Coins/Gems (Purchase Item)' })
  @ApiResponse({ status: 201, description: 'Mua vật phẩm thành công' })
  @ApiResponse({ status: 400, description: 'Không đủ tiền hoặc đã sở hữu vật phẩm này' })
  @ApiResponse({ status: 404, description: 'Vật phẩm không tồn tại' })
  purchaseItem(
    @CurrentUser() user: any,
    @Body() purchaseItemDto: PurchaseItemDto,
  ) {
    return this.shopService.purchaseItem(user.userId, purchaseItemDto);
  }

  @Get('purchases')
  @ApiOperation({ summary: 'Xem lịch sử mua đồ của bản thân (Get Purchase History)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiResponse({ status: 200, description: 'Lấy lịch sử mua hàng thành công' })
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
