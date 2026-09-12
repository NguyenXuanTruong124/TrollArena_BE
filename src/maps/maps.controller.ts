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
import { MapsService } from './maps.service';
import { CreateMapDto } from './dto/create-map.dto';
import { UpdateMapDto } from './dto/update-map.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

// =========================================================================
// 1. Controller dành cho Admin quản lý Map (CRUD)
// =========================================================================
@ApiTags('Map')
@Controller('admin/maps')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminMapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo mới bản đồ (Admin Create Map)' })
  @ApiResponse({ status: 201, description: 'Tạo bản đồ thành công' })
  @ApiResponse({ status: 400, description: 'Mã code bản đồ đã tồn tại' })
  createMap(@Body() dto: CreateMapDto) {
    return this.mapsService.createMap(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách tất cả bản đồ (Admin Get Maps)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Tìm theo tên hoặc mã code' })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean, description: 'Lọc theo trạng thái hoạt động' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách bản đồ thành công' })
  getMaps(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('isActive') isActive?: string,
  ) {
    return this.mapsService.getAdminMaps(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      isActive !== undefined ? isActive === 'true' : undefined,
    );
  }

  @Get(':mapId')
  @ApiOperation({ summary: 'Xem chi tiết bản đồ (Admin Get Map Detail)' })
  @ApiParam({ name: 'mapId', description: 'ID số của bản đồ (Map ID)' })
  @ApiResponse({ status: 200, description: 'Lấy chi tiết bản đồ thành công' })
  @ApiResponse({ status: 404, description: 'Bản đồ không tồn tại' })
  getMapDetail(@Param('mapId', ParseIntPipe) mapId: number) {
    return this.mapsService.getMapDetail(mapId);
  }

  @Patch(':mapId')
  @ApiOperation({ summary: 'Cập nhật bản đồ (Admin Update Map)' })
  @ApiParam({ name: 'mapId', description: 'ID số của bản đồ (Map ID)' })
  @ApiResponse({ status: 200, description: 'Cập nhật bản đồ thành công' })
  @ApiResponse({ status: 400, description: 'Mã code bị trùng lặp' })
  @ApiResponse({ status: 404, description: 'Bản đồ không tồn tại' })
  updateMap(
    @Param('mapId', ParseIntPipe) mapId: number,
    @Body() dto: UpdateMapDto,
  ) {
    return this.mapsService.updateMap(mapId, dto);
  }

  @Delete(':mapId')
  @ApiOperation({
    summary: 'Xóa hoặc vô hiệu hóa bản đồ (Admin Delete Map)',
    description: 'Nếu bản đồ chưa có trận đấu nào sẽ xóa vĩnh viễn; nếu đã có trận đấu sẽ tự động chuyển is_active: false để bảo toàn lịch sử',
  })
  @ApiParam({ name: 'mapId', description: 'ID số của bản đồ (Map ID)' })
  @ApiResponse({ status: 200, description: 'Xóa hoặc vô hiệu hóa bản đồ thành công' })
  @ApiResponse({ status: 404, description: 'Bản đồ không tồn tại' })
  deleteMap(@Param('mapId', ParseIntPipe) mapId: number) {
    return this.mapsService.deleteMap(mapId);
  }
}

// =========================================================================
// 2. Controller dành cho Player / Game Server lấy danh sách Map đang mở
// =========================================================================
@ApiTags('Map')
@Controller('maps')
export class MapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách các bản đồ đang mở hoạt động (Get Active Maps)' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách bản đồ thành công' })
  getActiveMaps() {
    return this.mapsService.getActiveMaps();
  }
}
