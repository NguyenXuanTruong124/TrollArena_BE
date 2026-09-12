import {
  Controller,
  Get,
  Post,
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
import { AppVersionsService } from './app-versions.service';
import { CreateAppVersionDto } from './dto/create-app-version.dto';
import { UpdateAppVersionDto } from './dto/update-app-version.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

// =========================================================================
// 1. Controller Admin Quản lý Phiên bản Ứng dụng (CRUD)
// =========================================================================
@ApiTags('App Version')
@Controller('admin/app-versions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminAppVersionsController {
  constructor(private readonly appVersionsService: AppVersionsService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo mới phiên bản ứng dụng (Admin Create Version)' })
  @ApiResponse({ status: 201, description: 'Tạo phiên bản thành công' })
  @ApiResponse({ status: 400, description: 'Phiên bản trên nền tảng này đã tồn tại' })
  create(@Body() dto: CreateAppVersionDto) {
    return this.appVersionsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách tất cả phiên bản (Admin Get Versions)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'component', required: false, description: 'Lọc theo thành phần (client, launcher...)' })
  @ApiQuery({ name: 'platform', required: false, description: 'Lọc theo hệ điều hành (android, windows, all...)' })
  @ApiQuery({ name: 'status', required: false, description: 'Lọc theo trạng thái (active, deprecated...)' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách phiên bản thành công' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('component') component?: string,
    @Query('platform') platform?: string,
    @Query('status') status?: string,
  ) {
    return this.appVersionsService.findAll(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      component,
      platform,
      status,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Xem chi tiết phiên bản (Admin Get Version Detail)' })
  @ApiParam({ name: 'id', description: 'ID số của phiên bản' })
  @ApiResponse({ status: 200, description: 'Lấy chi tiết phiên bản thành công' })
  @ApiResponse({ status: 404, description: 'Phiên bản không tồn tại' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.appVersionsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật phiên bản ứng dụng (Admin Update Version)' })
  @ApiParam({ name: 'id', description: 'ID số của phiên bản' })
  @ApiResponse({ status: 200, description: 'Cập nhật phiên bản thành công' })
  @ApiResponse({ status: 404, description: 'Phiên bản không tồn tại' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAppVersionDto,
  ) {
    return this.appVersionsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa phiên bản ứng dụng (Admin Delete Version)' })
  @ApiParam({ name: 'id', description: 'ID số của phiên bản' })
  @ApiResponse({ status: 200, description: 'Xóa phiên bản thành công' })
  @ApiResponse({ status: 404, description: 'Phiên bản không tồn tại' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.appVersionsService.remove(id);
  }
}

// =========================================================================
// 2. Controller Client / Game kiểm tra cập nhật phiên bản
// =========================================================================
@ApiTags('App Version')
@Controller('app-versions')
export class AppVersionsController {
  constructor(private readonly appVersionsService: AppVersionsService) {}

  @Get('check-update')
  @ApiOperation({
    summary: 'Kiểm tra phiên bản cập nhật (Check App Update)',
    description: 'Game client khi mở lên gọi API này để kiểm tra xem có bản cập nhật mới không và có bắt buộc update hay không',
  })
  @ApiQuery({ name: 'component', required: false, example: 'client', description: 'Thành phần kiểm tra' })
  @ApiQuery({ name: 'platform', required: false, example: 'android', description: 'Hệ điều hành hiện tại' })
  @ApiQuery({ name: 'currentVersion', required: false, example: '1.0.0', description: 'Phiên bản hiện tại của client' })
  @ApiResponse({ status: 200, description: 'Kiểm tra phiên bản thành công' })
  checkUpdate(
    @Query('component') component?: string,
    @Query('platform') platform?: string,
    @Query('currentVersion') currentVersion?: string,
  ) {
    return this.appVersionsService.checkUpdate(
      component || 'client',
      platform || 'all',
      currentVersion,
    );
  }
}
