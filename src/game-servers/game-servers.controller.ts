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
// 1. Controller for Admin Game Server Management (CRUD)
// =========================================================================
@ApiTags('Game Server')
@Controller('admin/game-servers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@ApiBearerAuth('jwt')
export class AdminGameServersController {
  constructor(private readonly gameServersService: GameServersService) {}

  @Post()
  @ApiOperation({ summary: 'Create Game Server (Admin)' })
  @ApiResponse({ status: 201, description: 'Created game server successfully' })
  @ApiResponse({ status: 400, description: 'Duplicate IP and Port' })
  create(@Body() dto: CreateGameServerDto) {
    return this.gameServersService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'List all game servers (Admin)' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiQuery({ name: 'search', required: false, description: 'Search by IP or server version' })
  @ApiQuery({ name: 'region', required: false, description: 'Filter by region (asia, eu, us...)' })
  @ApiQuery({ name: 'status', required: false, description: 'Filter by status (online, offline, maintenance...)' })
  @ApiResponse({ status: 200, description: 'Get game server list successfully' })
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
  @ApiOperation({ summary: 'Get game server detail (Admin)' })
  @ApiParam({ name: 'serverId', description: 'Game server UUID' })
  @ApiResponse({ status: 200, description: 'Get game server detail successfully' })
  @ApiResponse({ status: 404, description: 'Game server not found' })
  findOne(@Param('serverId') serverId: string) {
    return this.gameServersService.findOne(serverId);
  }

  @Patch(':serverId')
  @ApiOperation({ summary: 'Update game server (Admin)' })
  @ApiParam({ name: 'serverId', description: 'Game server UUID' })
  @ApiResponse({ status: 200, description: 'Game server updated successfully' })
  @ApiResponse({ status: 400, description: 'Duplicate IP and Port' })
  @ApiResponse({ status: 404, description: 'Game server not found' })
  update(
    @Param('serverId') serverId: string,
    @Body() dto: UpdateGameServerDto,
  ) {
    return this.gameServersService.update(serverId, dto);
  }

  @Delete(':serverId')
  @ApiOperation({
    summary: 'Delete or deactivate game server (Admin)',
    description: 'If server served matches, switches to offline to preserve history',
  })
  @ApiParam({ name: 'serverId', description: 'Game server UUID' })
  @ApiResponse({ status: 200, description: 'Deleted or moved to offline successfully' })
  @ApiResponse({ status: 404, description: 'Game server not found' })
  remove(@Param('serverId') serverId: string) {
    return this.gameServersService.remove(serverId);
  }
}

// =========================================================================
// 2. Controller for Game Server Heartbeat & Client Active Servers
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
    summary: 'Periodic server heartbeat',
    description: 'Game Server periodically calls to refresh active timestamp and connected player count',
  })
  @ApiParam({ name: 'serverId', description: 'Server UUID' })
  @ApiQuery({ name: 'currentPlayers', required: false, example: 2, description: 'Connected players count' })
  @ApiResponse({ status: 200, description: 'Heartbeat acknowledged' })
  @ApiResponse({ status: 400, description: 'Current players exceeds server capacity' })
  @ApiResponse({ status: 404, description: 'Game server not found' })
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
  @ApiOperation({ summary: 'Get active online game servers' })
  @ApiQuery({ name: 'region', required: false, description: 'Filter by region (asia, eu...)' })
  @ApiResponse({ status: 200, description: 'Get online servers successfully' })
  getActiveServers(@Query('region') region?: string) {
    return this.gameServersService.getActiveServers(region);
  }
}
