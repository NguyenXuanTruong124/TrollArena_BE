import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  ParseIntPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { CreateGemPackageDto } from './dto/create-gem-package.dto';
import { UpdateGemPackageDto } from './dto/update-gem-package.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('Admin')
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // 1. GET /api/admin/users - Admin Get Users
  @Get('users')
  @ApiOperation({ summary: 'Get player list (Admin Get Users)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Search by username or displayName' })
  @ApiQuery({ name: 'status', required: false, enum: ['Active', 'InActive'] })
  @ApiResponse({ status: 200, description: 'Get users successfully' })
  getUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getUsers(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      status,
    );
  }

  // 2. GET /api/admin/users/{userId} - Admin Get Player Profile (Chuyển về mục Admin theo yêu cầu)
  @Get('users/:userId')
  @ApiOperation({ summary: 'Get player profile details (Admin Get Player Profile)' })
  @ApiParam({ name: 'userId', description: 'Player UUID' })
  @ApiResponse({ status: 200, description: 'Get profile details successfully' })
  @ApiResponse({ status: 404, description: 'Player not found' })
  getUserProfile(@Param('userId') userId: string) {
    return this.adminService.getUserProfile(userId);
  }

  // 3. PATCH /api/admin/users/{userId}/status - Admin Update User Status
  @Patch('users/:userId/status')
  @ApiOperation({ summary: 'Deactivate / Reactivate account (Admin Update User Status)' })
  @ApiParam({ name: 'userId', description: 'Player UUID' })
  @ApiResponse({ status: 200, description: 'Status updated successfully' })
  updateUserStatus(
    @Param('userId') userId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(userId, dto);
  }

  // 4. POST /api/admin/categories - Admin Create Category
  @Post('categories')
  @ApiOperation({ summary: 'Create new item category (Admin Create Category)' })
  @ApiResponse({ status: 201, description: 'Category created successfully' })
  @ApiResponse({ status: 409, description: 'Category name already exists' })
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.adminService.createCategory(dto);
  }

  // 5. PATCH /api/admin/categories/{categoryId} - Admin Update Category
  @Patch('categories/:categoryId')
  @ApiOperation({ summary: 'Update item category (Admin Update Category)' })
  @ApiParam({ name: 'categoryId', description: 'Category UUID' })
  @ApiResponse({ status: 200, description: 'Category updated successfully' })
  @ApiResponse({ status: 409, description: 'Category name is already in use' })
  updateCategory(
    @Param('categoryId') categoryId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.adminService.updateCategory(categoryId, dto);
  }

  // 6. POST /api/admin/items - Admin Create Item
  @Post('items')
  @ApiOperation({ summary: 'Create new Shop item (Admin Create Item)' })
  @ApiResponse({ status: 201, description: 'Item created successfully' })
  @ApiResponse({ status: 409, description: 'Item name already exists in Shop' })
  createItem(@Body() dto: CreateItemDto) {
    return this.adminService.createItem(dto);
  }

  // 7. PATCH /api/admin/items/{itemId} - Admin Update Item
  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Update item details (Admin Update Item)' })
  @ApiParam({ name: 'itemId', description: 'Item UUID' })
  @ApiResponse({ status: 200, description: 'Item updated successfully' })
  @ApiResponse({ status: 409, description: 'Item name is already in use' })
  updateItem(
    @Param('itemId') itemId: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.adminService.updateItem(itemId, dto);
  }

  // 8. DELETE /api/admin/items/{itemId} - Admin Disable Item
  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Disable Shop item (Admin Disable Item)' })
  @ApiParam({ name: 'itemId', description: 'Item UUID' })
  @ApiResponse({ status: 200, description: 'Item disabled successfully' })
  disableItem(@Param('itemId') itemId: string) {
    return this.adminService.disableItem(itemId);
  }

  // 9. GET /api/admin/payments - Admin Get Transactions
  @Get('payments')
  @ApiOperation({ summary: 'Get payment transaction history (Admin Get Transactions)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Search by transaction code or username' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status' })
  @ApiResponse({ status: 200, description: 'Get transactions successfully' })
  getTransactions(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getTransactions(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      status,
    );
  }

  // 9b. GET /api/admin/purchases - Admin Get Shop Purchase History
  @Get('purchases')
  @ApiOperation({ summary: 'Get shop cosmetic purchase history across all users (Admin)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Search by username, display name, item name or order ID' })
  @ApiQuery({ name: 'currency', required: false, description: 'Filter by currency (coins | gems)' })
  @ApiQuery({ name: 'userId', required: false, description: 'Filter by specific user UUID' })
  @ApiQuery({ name: 'sortBy', required: false, description: 'Sort field (purchased_at | user | total_price)' })
  @ApiQuery({ name: 'sortOrder', required: false, description: 'Sort direction (asc | desc)' })
  @ApiResponse({ status: 200, description: 'Get shop purchases successfully' })
  getShopPurchases(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('currency') currency?: string,
    @Query('userId') userId?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.adminService.getShopPurchases(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      currency,
      userId,
      sortBy,
      sortOrder === 'asc' ? 'asc' : 'desc',
    );
  }

  // 10. GET /api/admin/matches - Admin Get Match History
  @Get('matches')
  @ApiOperation({ summary: 'Get match history (Admin Get Match History)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Frozen' })
  @ApiQuery({ name: 'status', required: false, example: 'completed' })
  @ApiQuery({ name: 'order', required: false, example: 'desc' })
  @ApiResponse({ status: 200, description: 'Get match history successfully' })
  getMatchHistory(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('order') order?: 'desc' | 'asc',
  ) {
    return this.adminService.getMatchHistory(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      status,
      order || 'desc',
    );
  }

  // 11. GET /api/admin/analytics/overview - Thống kê tổng quan Doanh thu & Người dùng đăng nhập
  @Get('analytics/overview')
  @ApiOperation({ summary: 'Get analytics overview (DAU, daily/monthly revenue)' })
  @ApiResponse({ status: 200, description: 'Get analytics successfully' })
  getAnalyticsOverview() {
    return this.adminService.getAnalyticsOverview();
  }

  // =========================================================================
  // 12. CRUD GÓI NẠP GEMS (/api/admin/gem-packages)
  // =========================================================================
  @Get('gem-packages')
  @ApiOperation({ summary: 'Get Gem top-up packages list (Admin)' })
  @ApiQuery({ name: 'search', required: false, description: 'Search by package name' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive'] })
  @ApiResponse({ status: 200, description: 'Get packages list successfully' })
  getGemPackages(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getGemPackages(search, status);
  }

  @Post('gem-packages')
  @ApiOperation({ summary: 'Create new Gem top-up package' })
  @ApiResponse({ status: 201, description: 'Package created successfully' })
  createGemPackage(@Body() dto: CreateGemPackageDto) {
    return this.adminService.createGemPackage(dto);
  }

  @Put('gem-packages/:id')
  @ApiOperation({ summary: 'Update Gem top-up package' })
  @ApiParam({ name: 'id', description: 'Package ID' })
  @ApiResponse({ status: 200, description: 'Package updated successfully' })
  updateGemPackage(
    @Param('id') id: string,
    @Body() dto: UpdateGemPackageDto,
  ) {
    return this.adminService.updateGemPackage(id, dto);
  }

  @Delete('gem-packages/:id')
  @ApiOperation({ summary: 'Delete Gem top-up package' })
  @ApiParam({ name: 'id', description: 'Package ID' })
  @ApiResponse({ status: 200, description: 'Package deleted successfully' })
  deleteGemPackage(@Param('id') id: string) {
    return this.adminService.deleteGemPackage(id);
  }

  @Patch('gem-packages/:id/toggle')
  @ApiOperation({ summary: 'Toggle Gem package active status' })
  @ApiParam({ name: 'id', description: 'Package ID' })
  @ApiResponse({ status: 200, description: 'Package status toggled successfully' })
  toggleGemPackageStatus(@Param('id') id: string) {
    return this.adminService.toggleGemPackageStatus(id);
  }
}
