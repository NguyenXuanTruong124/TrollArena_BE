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
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { GameServersService } from './game-servers.service';
import { CreateGameServerDto } from './dto/create-game-server.dto';
import { UpdateGameServerDto } from './dto/update-game-server.dto';
import { HeartbeatDto } from './dto/heartbeat.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

// =========================================================================
// 1. Controller Admin Quản lý Game Server (CRUD)
// =========================================================================
@ApiTags('Game Server')
@Controller('admin/game-servers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminGameServersController {
  constructor(private readonly gameServersService: GameServersService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo máy chủ game mới (Admin Create Game Server)' })
  @ApiResponse({ status: 201, description: 'Tạo máy chủ thành công' })
  @ApiResponse({ status: 400, description: 'IP và Port bị trùng lặp' })
  create(@Body() dto: CreateGameServerDto) {
    return this.gameServersService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách tất cả máy chủ game (Admin Get Game Servers)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Tìm theo IP hoặc phiên bản server' })
  @ApiQuery({ name: 'region', required: false, description: 'Lọc theo khu vực (asia, eu, us...)' })
  @ApiQuery({ name: 'status', required: false, description: 'Lọc theo trạng thái (online, offline, maintenance...)' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách máy chủ thành công' })
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('region') region?: string,
    @Query('status') status?: string,
  ) {
    return this.gameServersService.findAll(
      page ? Number(page) : 1,
      limit ? Number(limit) : 20,
      search,
      region,
      status,
    );
  }

  @Get(':serverId')
  @ApiOperation({ summary: 'Xem chi tiết máy chủ game (Admin Get Game Server Detail)' })
  @ApiParam({ name: 'serverId', description: 'UUID của máy chủ game' })
  @ApiResponse({ status: 200, description: 'Lấy chi tiết máy chủ thành công' })
  @ApiResponse({ status: 404, description: 'Máy chủ không tồn tại' })
  findOne(@Param('serverId') serverId: string) {
    return this.gameServersService.findOne(serverId);
  }

  @Patch(':serverId')
  @ApiOperation({ summary: 'Cập nhật thông tin máy chủ game (Admin Update Game Server)' })
  @ApiParam({ name: 'serverId', description: 'UUID của máy chủ game' })
  @ApiResponse({ status: 200, description: 'Cập nhật máy chủ thành công' })
  @ApiResponse({ status: 400, description: 'IP và Port bị trùng lặp' })
  @ApiResponse({ status: 404, description: 'Máy chủ không tồn tại' })
  update(
    @Param('serverId') serverId: string,
    @Body() dto: UpdateGameServerDto,
  ) {
    return this.gameServersService.update(serverId, dto);
  }

  @Delete(':serverId')
  @ApiOperation({
    summary: 'Xóa hoặc vô hiệu hóa máy chủ game (Admin Delete Game Server)',
    description: 'Nếu máy chủ đã từng phục vụ trận đấu sẽ tự động chuyển sang offline để bảo toàn lịch sử',
  })
  @ApiParam({ name: 'serverId', description: 'UUID của máy chủ game' })
  @ApiResponse({ status: 200, description: 'Xóa hoặc chuyển offline máy chủ thành công' })
  @ApiResponse({ status: 404, description: 'Máy chủ không tồn tại' })
  remove(@Param('serverId') serverId: string) {
    return this.gameServersService.remove(serverId);
  }
}

// =========================================================================
// 2. Controller dành cho Game Server gửi Heartbeat & Client xem Server Online
// =========================================================================
@ApiTags('Game Server')
@Controller('game-servers')
export class GameServersController {
  constructor(private readonly gameServersService: GameServersService) {}

  @Patch(':serverId/heartbeat')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('game_server', 'admin')
  @ApiBearerAuth('jwt')
  @ApiOperation({
    summary: 'Báo nhịp tim định kỳ máy chủ (Game Server Heartbeat)',
    description: 'Game Server định kỳ gọi để cập nhật thời gian hoạt động và số lượng người chơi đang kết nối',
  })
  @ApiParam({ name: 'serverId', description: 'UUID của máy chủ' })
  @ApiQuery({ name: 'currentPlayers', required: false, example: 2, description: 'Số người chơi đang kết nối' })
  @ApiResponse({ status: 200, description: 'Ghi nhận heartbeat thành công' })
  @ApiResponse({ status: 400, description: 'Số lượng người chơi vượt quá sức chứa tối đa của server' })
  @ApiResponse({ status: 404, description: 'Máy chủ không tồn tại' })
  heartbeat(
    @Param('serverId') serverId: string,
    @Query('currentPlayers') queryCurrentPlayers?: string,
    @Body() bodyDto?: HeartbeatDto,
  ) {
    let players: number | undefined = undefined;
    if (queryCurrentPlayers !== undefined && queryCurrentPlayers !== '') {
      players = Number(queryCurrentPlayers);
    } else if (bodyDto?.currentPlayers !== undefined) {
      players = Number(bodyDto.currentPlayers);
    }

    return this.gameServersService.heartbeat(serverId, players);
  }

  @Get()
  @ApiOperation({ summary: 'Lấy danh sách các máy chủ Online (Get Active Game Servers)' })
  @ApiQuery({ name: 'region', required: false, description: 'Lọc theo khu vực (asia, eu...)' })
  @ApiResponse({ status: 200, description: 'Lấy danh sách máy chủ online thành công' })
  getActiveServers(@Query('region') region?: string) {
    return this.gameServersService.getActiveServers(region);
  }
}
