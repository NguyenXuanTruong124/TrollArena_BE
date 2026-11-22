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
  @ApiOperation({ summary: 'Lấy danh sách người chơi (Admin Get Users)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Tìm theo username/displayName' })
  @ApiQuery({ name: 'status', required: false, enum: ['Active', 'InActive'] })
  @ApiResponse({ status: 200, description: 'Lấy danh sách thành công' })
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
  @ApiOperation({ summary: 'Tra cứu chi tiết hồ sơ người chơi (Admin Get Player Profile)' })
  @ApiParam({ name: 'userId', description: 'UUID của người chơi' })
  @ApiResponse({ status: 200, description: 'Lấy hồ sơ chi tiết thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy người chơi' })
  getUserProfile(@Param('userId') userId: string) {
    return this.adminService.getUserProfile(userId);
  }

  // 3. PATCH /api/admin/users/{userId}/status - Admin Update User Status
  @Patch('users/:userId/status')
  @ApiOperation({ summary: 'Khóa / Mở khóa tài khoản (Admin Update User Status)' })
  @ApiParam({ name: 'userId', description: 'UUID của người chơi' })
  @ApiResponse({ status: 200, description: 'Cập nhật trạng thái thành công' })
  updateUserStatus(
    @Param('userId') userId: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(userId, dto);
  }

  // 4. POST /api/admin/categories - Admin Create Category
  @Post('categories')
  @ApiOperation({ summary: 'Tạo mới danh mục vật phẩm (Admin Create Category)' })
  @ApiResponse({ status: 201, description: 'Tạo danh mục thành công' })
  @ApiResponse({ status: 409, description: 'Tên danh mục đã tồn tại' })
  createCategory(@Body() dto: CreateCategoryDto) {
    return this.adminService.createCategory(dto);
  }

  // 5. PATCH /api/admin/categories/{categoryId} - Admin Update Category
  @Patch('categories/:categoryId')
  @ApiOperation({ summary: 'Cập nhật danh mục vật phẩm (Admin Update Category)' })
  @ApiParam({ name: 'categoryId', description: 'UUID của danh mục' })
  @ApiResponse({ status: 200, description: 'Cập nhật danh mục thành công' })
  @ApiResponse({ status: 409, description: 'Tên danh mục đã được sử dụng' })
  updateCategory(
    @Param('categoryId') categoryId: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.adminService.updateCategory(categoryId, dto);
  }

  // 6. POST /api/admin/items - Admin Create Item
  @Post('items')
  @ApiOperation({ summary: 'Tạo mới vật phẩm trong Shop (Admin Create Item)' })
  @ApiResponse({ status: 201, description: 'Tạo vật phẩm thành công' })
  @ApiResponse({ status: 409, description: 'Tên vật phẩm đã tồn tại trong Shop' })
  createItem(@Body() dto: CreateItemDto) {
    return this.adminService.createItem(dto);
  }

  // 7. PATCH /api/admin/items/{itemId} - Admin Update Item
  @Patch('items/:itemId')
  @ApiOperation({ summary: 'Cập nhật thông tin vật phẩm (Admin Update Item)' })
  @ApiParam({ name: 'itemId', description: 'UUID của vật phẩm' })
  @ApiResponse({ status: 200, description: 'Cập nhật vật phẩm thành công' })
  @ApiResponse({ status: 409, description: 'Tên vật phẩm đã được sử dụng' })
  updateItem(
    @Param('itemId') itemId: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.adminService.updateItem(itemId, dto);
  }

  // 8. DELETE /api/admin/items/{itemId} - Admin Disable Item
  @Delete('items/:itemId')
  @ApiOperation({ summary: 'Vô hiệu hóa bán vật phẩm (Admin Disable Item)' })
  @ApiParam({ name: 'itemId', description: 'UUID của vật phẩm' })
  @ApiResponse({ status: 200, description: 'Vô hiệu hóa thành công' })
  disableItem(@Param('itemId') itemId: string) {
    return this.adminService.disableItem(itemId);
  }

  // 9. GET /api/admin/payments - Admin Get Transactions
  @Get('payments')
  @ApiOperation({ summary: 'Xem lịch sử giao dịch nạp tiền (Admin Get Transactions)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Tìm theo mã GD hoặc username' })
  @ApiQuery({ name: 'status', required: false, description: 'Lọc theo trạng thái' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách giao dịch thành công' })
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

  // 10. GET /api/admin/matches - Admin Get Match History
  @Get('matches')
  @ApiOperation({ summary: 'Xem lịch sử các trận đấu (Admin Get Match History)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, example: 'Frozen' })
  @ApiQuery({ name: 'status', required: false, example: 'completed' })
  @ApiQuery({ name: 'order', required: false, example: 'desc' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách trận đấu thành công' })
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
  @ApiOperation({ summary: 'Lấy dữ liệu thống kê tổng quan doanh thu và người dùng (DAU, Doanh thu ngày/tháng)' })
  @ApiResponse({ status: 200, description: 'Lấy thống kê thành công' })
  getAnalyticsOverview() {
    return this.adminService.getAnalyticsOverview();
  }

  // =========================================================================
  // 12. CRUD GÓI NẠP GEMS (/api/admin/gem-packages)
  // =========================================================================
  @Get('gem-packages')
  @ApiOperation({ summary: 'Lấy danh sách các gói nạp Gems (Admin)' })
  @ApiQuery({ name: 'search', required: false, description: 'Tìm theo tên gói' })
  @ApiQuery({ name: 'status', required: false, enum: ['active', 'inactive'] })
  @ApiResponse({ status: 200, description: 'Lấy danh sách gói nạp thành công' })
  getGemPackages(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.getGemPackages(search, status);
  }

  @Post('gem-packages')
  @ApiOperation({ summary: 'Tạo gói nạp Gems mới' })
  @ApiResponse({ status: 201, description: 'Tạo gói nạp thành công' })
  createGemPackage(@Body() dto: CreateGemPackageDto) {
    return this.adminService.createGemPackage(dto);
  }

  @Put('gem-packages/:id')
  @ApiOperation({ summary: 'Cập nhật thông tin gói nạp Gems' })
  @ApiParam({ name: 'id', description: 'ID gói nạp' })
  @ApiResponse({ status: 200, description: 'Cập nhật gói nạp thành công' })
  updateGemPackage(
    @Param('id') id: string,
    @Body() dto: UpdateGemPackageDto,
  ) {
    return this.adminService.updateGemPackage(id, dto);
  }

  @Delete('gem-packages/:id')
  @ApiOperation({ summary: 'Xóa gói nạp Gems' })
  @ApiParam({ name: 'id', description: 'ID gói nạp' })
  @ApiResponse({ status: 200, description: 'Xóa gói nạp thành công' })
  deleteGemPackage(@Param('id') id: string) {
    return this.adminService.deleteGemPackage(id);
  }

  @Patch('gem-packages/:id/toggle')
  @ApiOperation({ summary: 'Bật / tắt trạng thái kích hoạt của gói nạp' })
  @ApiParam({ name: 'id', description: 'ID gói nạp' })
  @ApiResponse({ status: 200, description: 'Đổi trạng thái gói nạp thành công' })
  toggleGemPackageStatus(@Param('id') id: string) {
    return this.adminService.toggleGemPackageStatus(id);
  }
}
