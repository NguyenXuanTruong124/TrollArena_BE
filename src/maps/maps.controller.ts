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
// 1. Controller for Admin Map Management (CRUD)
// =========================================================================
@ApiTags('Map')
@Controller('admin/maps')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminMapsController {
  constructor(private readonly mapsService: MapsService) {}

  @Post()
  @ApiOperation({ summary: 'Create Map (Admin)' })
  @ApiResponse({ status: 201, description: 'Map created successfully' })
  @ApiResponse({ status: 400, description: 'Map code already exists' })
  createMap(@Body() dto: CreateMapDto) {
    return this.mapsService.createMap(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all maps (Admin)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Search by name or code' })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean, description: 'Filter by active status' })
  @ApiResponse({ status: 200, description: 'Get map list successfully' })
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
  @ApiOperation({ summary: 'Get map detail (Admin)' })
  @ApiParam({ name: 'mapId', description: 'Map numerical ID' })
  @ApiResponse({ status: 200, description: 'Get map detail successfully' })
  @ApiResponse({ status: 404, description: 'Map not found' })
  getMapDetail(@Param('mapId', ParseIntPipe) mapId: number) {
    return this.mapsService.getMapDetail(mapId);
  }

  @Patch(':mapId')
  @ApiOperation({ summary: 'Update map (Admin)' })
  @ApiParam({ name: 'mapId', description: 'Map numerical ID' })
  @ApiResponse({ status: 200, description: 'Map updated successfully' })
  @ApiResponse({ status: 400, description: 'Duplicate map code' })
  @ApiResponse({ status: 404, description: 'Map not found' })
  updateMap(
    @Param('mapId', ParseIntPipe) mapId: number,
    @Body() dto: UpdateMapDto,
  ) {
    return this.mapsService.updateMap(mapId, dto);
  }

  @Delete(':mapId')
  @ApiOperation({
    summary: 'Delete or deactivate map (Admin)',
    description: 'If matches were played, soft-deletes (is_active: false) to preserve match history; otherwise permanently deletes',
  })
  @ApiParam({ name: 'mapId', description: 'Map numerical ID' })
  @ApiResponse({ status: 200, description: 'Deleted or deactivated map successfully' })
  @ApiResponse({ status: 404, description: 'Map not found' })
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
