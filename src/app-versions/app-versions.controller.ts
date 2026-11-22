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
// 1. Controller for Admin App Version Management (CRUD)
// =========================================================================
@ApiTags('App Version')
@Controller('admin/app-versions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminAppVersionsController {
  constructor(private readonly appVersionsService: AppVersionsService) {}

  @Post()
  @ApiOperation({ summary: 'Create App Version (Admin)' })
  @ApiResponse({ status: 201, description: 'Version created successfully' })
  @ApiResponse({ status: 400, description: 'Version for this platform already exists' })
  create(@Body() dto: CreateAppVersionDto) {
    return this.appVersionsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all app versions (Admin)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'component', required: false, description: 'Filter by component (client, launcher...)' })
  @ApiQuery({ name: 'platform', required: false, description: 'Filter by OS platform (android, windows, all...)' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status (active, deprecated...)' })
  @ApiResponse({ status: 200, description: 'Get version list successfully' })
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
  @ApiOperation({ summary: 'Get app version detail (Admin)' })
  @ApiParam({ name: 'id', description: 'Version numerical ID' })
  @ApiResponse({ status: 200, description: 'Get version detail successfully' })
  @ApiResponse({ status: 404, description: 'Version not found' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.appVersionsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update app version (Admin)' })
  @ApiParam({ name: 'id', description: 'Version numerical ID' })
  @ApiResponse({ status: 200, description: 'Version updated successfully' })
  @ApiResponse({ status: 404, description: 'Version not found' })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAppVersionDto,
  ) {
    return this.appVersionsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete app version (Admin)' })
  @ApiParam({ name: 'id', description: 'Version numerical ID' })
  @ApiResponse({ status: 200, description: 'Version deleted successfully' })
  @ApiResponse({ status: 404, description: 'Version not found' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.appVersionsService.remove(id);
  }
}

// =========================================================================
// 2. Controller Client / Game check update version
// =========================================================================
@ApiTags('App Version')
@Controller('app-versions')
export class AppVersionsController {
  constructor(private readonly appVersionsService: AppVersionsService) {}

  @Get('check-update')
  @ApiOperation({
    summary: 'Check App Update',
    description: 'Game client calls this endpoint on startup to verify if a new update is available and if mandatory',
  })
  @ApiQuery({ name: 'component', required: false, example: 'client', description: 'Component to check' })
  @ApiQuery({ name: 'platform', required: false, example: 'android', description: 'Current operating system platform' })
  @ApiQuery({ name: 'currentVersion', required: false, example: '1.0.0', description: 'Current client version' })
  @ApiResponse({ status: 200, description: 'Version check completed successfully' })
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
