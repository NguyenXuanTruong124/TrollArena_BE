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
  @ApiOperation({ summary: 'Get player full inventory' })
  @ApiResponse({ status: 200, description: 'Get inventory successfully' })
  getInventory(@CurrentUser() user: any) {
    return this.inventoryService.getInventory(user.userId);
  }

  // 1b. GET /api/inventory/equipped - Lấy các vật phẩm đang trang bị (Get Equipped Items)
  @Get('equipped')
  @ApiOperation({
    summary: 'Get currently equipped items',
    description: 'Player views own equipped items. Game Server or Admin can pass ?userId=... to view player equipment',
  })
  @ApiQuery({
    name: 'userId',
    required: false,
    description: 'Player UUID (for Game Server or Admin)',
  })
  @ApiResponse({ status: 200, description: 'Get equipped items successfully' })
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
  @ApiOperation({ summary: 'Equip item from inventory' })
  @ApiResponse({ status: 200, description: 'Equipped item successfully' })
  @ApiResponse({ status: 404, description: 'Item not owned' })
  equipItem(
    @CurrentUser() user: any,
    @Body() equipItemDto: EquipItemDto,
  ) {
    return this.inventoryService.equipItem(user.userId, equipItemDto.itemId);
  }

  // 3. PATCH /api/inventory/unequip - Tháo trang bị
  @Patch('unequip')
  @ApiOperation({ summary: 'Unequip item' })
  @ApiResponse({ status: 200, description: 'Unequipped item successfully' })
  @ApiResponse({ status: 404, description: 'Item not owned' })
  unequipItem(
    @CurrentUser() user: any,
    @Body() equipItemDto: EquipItemDto,
  ) {
    return this.inventoryService.unequipItem(user.userId, equipItemDto.itemId);
  }

  // 4. GET /api/inventory/{CategoryId} - Lọc theo danh mục
  @Get(':categoryId')
  @ApiOperation({
    summary: 'Filter inventory by category (Get Owned Skins/Emotes/Weapons)',
    description: 'Pass category UUID to filter owned items',
  })
  @ApiParam({ name: 'categoryId', description: 'Category UUID (Category ID)' })
  @ApiResponse({ status: 200, description: 'Filtered inventory successfully' })
  getInventoryByCategory(
    @CurrentUser() user: any,
    @Param('categoryId') categoryId: string,
  ) {
    return this.inventoryService.getInventoryByCategory(user.userId, categoryId);
  }
}
