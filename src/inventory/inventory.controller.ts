import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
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
import { InventoryService } from './inventory.service';
import { EquipItemDto } from './dto/equip-item.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';

@ApiTags('Inventory')
@Controller('inventory')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('user', 'admin', 'game_server')
@ApiBearerAuth('jwt')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  // 1. GET /api/inventory - Lấy toàn bộ kho đồ
  @Get()
  @ApiOperation({ summary: 'Lấy toàn bộ kho đồ của người chơi (Get Inventory)' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách kho đồ thành công' })
  getInventory(@CurrentUser() user: any) {
    return this.inventoryService.getInventory(user.userId);
  }

  // 1b. GET /api/inventory/equipped - Lấy các vật phẩm đang trang bị (Get Equipped Items)
  @Get('equipped')
  @ApiOperation({
    summary: 'Lấy các vật phẩm đang được trang bị (Get Equipped Items)',
    description: 'Người chơi xem trang bị của mình. Game Server hoặc Admin có thể truyền ?userId=... để xem trang bị của người chơi',
  })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'UUID của người chơi (dành cho Game Server hoặc Admin)',
  })
  @ApiResponse({ status: 200, description: 'Lấy danh sách trang bị thành công' })
  getEquippedItems(
    @CurrentUser() user: any,
    @Query('userId') queryUserId?: string,
  ) {
    const targetUserId =
      queryUserId && (user.role === 'admin' || user.role === 'game_server')
        ? queryUserId
        : user.userId;
    return this.inventoryService.getEquippedItems(targetUserId);
  }

  // 2. PATCH /api/inventory/equip - Trang bị vật phẩm (đặt trước :categoryId)
  @Patch('equip')
  @ApiOperation({ summary: 'Trang bị vật phẩm trong kho đồ (Equip Item)' })
  @ApiResponse({ status: 200, description: 'Trang bị thành công' })
  @ApiResponse({ status: 404, description: 'Vật phẩm chưa sở hữu' })
  equipItem(
    @CurrentUser() user: any,
    @Body() equipItemDto: EquipItemDto,
  ) {
    return this.inventoryService.equipItem(user.userId, equipItemDto.itemId);
  }

  // 3. PATCH /api/inventory/unequip - Tháo trang bị
  @Patch('unequip')
  @ApiOperation({ summary: 'Tháo trang bị vật phẩm (Unequip Item)' })
  @ApiResponse({ status: 200, description: 'Tháo trang bị thành công' })
  @ApiResponse({ status: 404, description: 'Vật phẩm chưa sở hữu' })
  unequipItem(
    @CurrentUser() user: any,
    @Body() equipItemDto: EquipItemDto,
  ) {
    return this.inventoryService.unequipItem(user.userId, equipItemDto.itemId);
  }

  // 4. GET /api/inventory/{CategoryId} - Lọc theo danh mục
  @Get(':categoryId')
  @ApiOperation({
    summary: 'Lọc kho đồ theo danh mục (Get Owned Skins/Emotes/Weapons)',
    description: 'Truyền UUID của danh mục để lọc các vật phẩm đã sở hữu',
  })
  @ApiParam({ name: 'categoryId', description: 'UUID của danh mục (Category ID)' })
  @ApiResponse({ status: 200, description: 'Lọc danh sách kho đồ thành công' })
  getInventoryByCategory(
    @CurrentUser() user: any,
    @Param('categoryId') categoryId: string,
  ) {
    return this.inventoryService.getInventoryByCategory(user.userId, categoryId);
  }
}
