import {
  Controller,
  Get,
  Post,
  Param,
  Headers,
  HttpCode,
  HttpStatus,
  HttpException,
  NotFoundException,
  UnauthorizedException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiHeader,
} from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { RoomRegistryService } from './services/room-registry.service';
import { ServerProcessManagerService } from './services/server-process-manager.service';
import {
  RoomResponseDto,
  ServerStatusResponseDto,
  CleanupResponseDto,
  HealthResponseDto,
} from './dto/room-response.dto';

@ApiTags('Room Server Manager')
@Controller('rooms')
export class RoomsController {
  private readonly logger = new Logger('RoomsController');

  constructor(
    private readonly roomRegistry: RoomRegistryService,
    private readonly serverProcessManager: ServerProcessManagerService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Create Room & Launch Server process',
    description:
      'Allocates port in range 7777-7877 and launches Unity Dedicated Server background process.',
  })
  @ApiResponse({ status: 201, description: 'Room created successfully', type: RoomResponseDto })
  @ApiResponse({ status: 500, description: 'Failed to launch Unity Dedicated Server executable' })
  @ApiResponse({ status: 503, description: 'No available server ports' })
  async createRoom(): Promise<RoomResponseDto> {
    const room = this.roomRegistry.createRoom();

    if (!room) {
      throw new HttpException('No available server ports.', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const started = await this.serverProcessManager.startServer(room.roomId, room.port);

    if (!started) {
      this.roomRegistry.removeRoom(room.roomId);
      throw new InternalServerErrorException('Failed to launch Unity Dedicated Server.');
    }

    room.status = 'Starting';
    return room;
  }

  @Get(':roomId')
  @ApiOperation({ summary: 'Get room details by Room ID' })
  @ApiParam({ name: 'roomId', description: 'Room ID (6 Hex characters, e.g. A1B2C3)', example: 'A1B2C3' })
  @ApiResponse({ status: 200, description: 'Get room details successfully', type: RoomResponseDto })
  @ApiResponse({ status: 404, description: 'Room not found' })
  getRoom(@Param('roomId') roomId: string): RoomResponseDto {
    const room = this.roomRegistry.getRoom(roomId);
    if (!room) {
      throw new NotFoundException({ error: 'Room not found.' });
    }
    return room;
  }

  @Get()
  @ApiOperation({ summary: 'Get all active rooms' })
  @ApiResponse({ status: 200, description: 'Room list', type: [RoomResponseDto] })
  getAllRooms(): RoomResponseDto[] {
    return this.roomRegistry.getAllRooms();
  }

  @Get(':roomId/server-status')
  @ApiOperation({ summary: 'Check Unity Server process status of room' })
  @ApiParam({ name: 'roomId', description: 'Room ID', example: 'A1B2C3' })
  @ApiResponse({ status: 200, description: 'Server process status', type: ServerStatusResponseDto })
  @ApiResponse({ status: 404, description: 'Room not found' })
  getServerStatus(@Param('roomId') roomId: string): ServerStatusResponseDto {
    const room = this.roomRegistry.getRoom(roomId);
    if (!room) {
      throw new NotFoundException({ error: 'Room not found.' });
    }

    const running = this.serverProcessManager.isServerRunning(room.roomId);

    return {
      roomId: room.roomId,
      port: room.port,
      processRunning: running,
    };
  }
}

@ApiTags('Room Server Manager (Internal)')
@Controller('internal/rooms')
export class InternalRoomsController {
  private readonly logger = new Logger('InternalRoomsController');

  constructor(
    private readonly configService: ConfigService,
    private readonly roomRegistry: RoomRegistryService,
    private readonly serverProcessManager: ServerProcessManagerService,
  ) {}

  @Post(':roomId/cleanup')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Request room cleanup and stop Unity Server process (Internal Cleanup)',
    description:
      'Internal endpoint called by Unity Server when match ends. Requires X-Cleanup-Token header.',
  })
  @ApiParam({ name: 'roomId', description: 'Room ID to cleanup', example: 'A1B2C3' })
  @ApiResponse({ status: 202, description: 'Cleanup scheduled (in 3 seconds)', type: CleanupResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid cleanup token' })
  @ApiResponse({ status: 404, description: 'Room not found' })
  cleanupRoom(
    @Param('roomId') roomId: string,
    @Headers('x-cleanup-token') cleanupTokenHeader?: string,
  ): CleanupResponseDto {
    const expectedToken = this.configService.get<string>(
      'GAME_SERVER_CLEANUP_TOKEN',
      'trollarena_secure_cleanup_token_2026',
    );

    if (!expectedToken) {
      throw new HttpException('Cleanup token not configured.', HttpStatus.SERVICE_UNAVAILABLE);
    }

    const providedToken = cleanupTokenHeader || '';

    const expectedBytes = Buffer.from(expectedToken, 'utf8');
    const providedBytes = Buffer.from(providedToken, 'utf8');

    if (
      expectedBytes.length !== providedBytes.length ||
      !crypto.timingSafeEqual(expectedBytes, providedBytes)
    ) {
      this.logger.warn(`[CLEANUP] 🚫 Token dọn dẹp không hợp lệ cho Room [${roomId}]`);
      throw new UnauthorizedException('Incorrect cleanup token');
    }

    const room = this.roomRegistry.getRoom(roomId);
    if (!room) {
      throw new NotFoundException({ error: 'Room not found.' });
    }

    setTimeout(async () => {
      this.logger.log(`[CLEANUP] ⏳ Bắt đầu thực hiện dọn dẹp Room [${room.roomId}] sau 3 giây...`);
      const stopped = await this.serverProcessManager.stopServer(room.roomId);
      if (stopped) {
        this.roomRegistry.removeRoom(room.roomId);
      }
    }, 3000);

    return {
      roomId: room.roomId,
      status: 'Cleanup scheduled',
    };
  }
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'System Health Check' })
  @ApiResponse({ status: 200, description: 'Server operational', type: HealthResponseDto })
  checkHealth(): HealthResponseDto {
    return {
      status: 'healthy',
      timestamp: new Date(),
    };
  }
}

