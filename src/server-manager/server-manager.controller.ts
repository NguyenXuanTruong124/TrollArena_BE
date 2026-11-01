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

// =========================================================================
// 1. Controller Quản lý tạo và tra cứu Phòng Game (Rooms API)
// =========================================================================
@ApiTags('Room Server Manager')
@Controller('rooms')
export class RoomsController {
  private readonly logger = new Logger('RoomsController');

  constructor(
    private readonly roomRegistry: RoomRegistryService,
    private readonly serverProcessManager: ServerProcessManagerService,
  ) {}

  // 1.1 POST /api/rooms - Tạo phòng mới & Bật Unity Dedicated Server
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Tạo phòng mới và khởi động tiến trình Game Server (Create Room & Launch Server)',
    description:
      'Tự động cấp phát Port trong dải 7777-7877 và khởi chạy tiến trình Unity Dedicated Server ngầm.',
  })
  @ApiResponse({ status: 201, description: 'Tạo phòng thành công', type: RoomResponseDto })
  @ApiResponse({ status: 500, description: 'Lỗi khi khởi chạy file Unity Dedicated Server' })
  @ApiResponse({ status: 503, description: 'Không còn cổng mạng (Port) khả dụng' })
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

  // 1.2 GET /api/rooms/:roomId - Tra cứu thông tin phòng
  @Get(':roomId')
  @ApiOperation({ summary: 'Lấy thông tin chi tiết của phòng theo mã Room ID' })
  @ApiParam({ name: 'roomId', description: 'Mã phòng (6 ký tự Hex, vd: A1B2C3)', example: 'A1B2C3' })
  @ApiResponse({ status: 200, description: 'Lấy thông tin phòng thành công', type: RoomResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy phòng' })
  getRoom(@Param('roomId') roomId: string): RoomResponseDto {
    const room = this.roomRegistry.getRoom(roomId);
    if (!room) {
      throw new NotFoundException({ error: 'Room not found.' });
    }
    return room;
  }

  // 1.3 GET /api/rooms - Danh sách tất cả các phòng đang có
  @Get()
  @ApiOperation({ summary: 'Lấy danh sách tất cả các phòng đang hoạt động' })
  @ApiResponse({ status: 200, description: 'Danh sách phòng', type: [RoomResponseDto] })
  getAllRooms(): RoomResponseDto[] {
    return this.roomRegistry.getAllRooms();
  }

  // 1.4 GET /api/rooms/:roomId/server-status - Trạng thái tiến trình của server phòng
  @Get(':roomId/server-status')
  @ApiOperation({ summary: 'Kiểm tra trạng thái tiến trình Unity Server của phòng' })
  @ApiParam({ name: 'roomId', description: 'Mã phòng', example: 'A1B2C3' })
  @ApiResponse({ status: 200, description: 'Trạng thái tiến trình', type: ServerStatusResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy phòng' })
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

// =========================================================================
// 2. Controller Dọn dẹp phòng nội bộ (Internal Cleanup API)
// =========================================================================
@ApiTags('Room Server Manager (Internal)')
@Controller('internal/rooms')
export class InternalRoomsController {
  private readonly logger = new Logger('InternalRoomsController');

  constructor(
    private readonly configService: ConfigService,
    private readonly roomRegistry: RoomRegistryService,
    private readonly serverProcessManager: ServerProcessManagerService,
  ) {}

  // 2.1 POST /api/internal/rooms/:roomId/cleanup - Dọn dẹp phòng và tắt server
  @Post(':roomId/cleanup')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Yêu cầu dọn dẹp phòng và tắt tiến trình Unity Server (Internal Cleanup)',
    description:
      'Chỉ dành cho Unity Server hoặc hệ thống nội bộ gọi khi kết thúc trận. Yêu cầu header X-Cleanup-Token.',
  })
  @ApiParam({ name: 'roomId', description: 'Mã phòng cần dọn dẹp', example: 'A1B2C3' })
    @ApiResponse({ status: 202, description: 'Đã lên lịch dọn dẹp (sau 3 giây)', type: CleanupResponseDto })
  @ApiResponse({ status: 401, description: 'Token dọn dẹp không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy phòng' })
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

    // So sánh chuỗi constant-time chống tấn công Timing Attack
    if (
      expectedBytes.length !== providedBytes.length ||
      !crypto.timingSafeEqual(expectedBytes, providedBytes)
    ) {
      this.logger.warn(`[CLEANUP] 🚫 Token dọn dẹp không hợp lệ cho Room [${roomId}]`);
      throw new UnauthorizedException('Token dọn dẹp không chính xác');
    }

    const room = this.roomRegistry.getRoom(roomId);
    if (!room) {
      throw new NotFoundException({ error: 'Room not found.' });
    }

    // Đợi 3 giây để Unity Server có thời gian hoàn tất các RPC thông báo cho Client
    // Sau đó tắt tiến trình và thu hồi port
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

// =========================================================================
// 3. Controller Kiểm tra sức khỏe hệ thống (Health Check API)
// =========================================================================
@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Kiểm tra trạng thái máy chủ (Health Check)' })
  @ApiResponse({ status: 200, description: 'Máy chủ hoạt động bình thường', type: HealthResponseDto })
  checkHealth(): HealthResponseDto {
    return {
      status: 'healthy',
      timestamp: new Date(),
    };
  }
}

