import {
  Controller,
  Get,
  Patch,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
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
@Roles('user', 'admin')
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
