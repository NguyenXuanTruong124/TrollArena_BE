import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import { RoomInfo } from '../interfaces/room-info.interface';

@Injectable()
export class RoomRegistryService {
  private readonly logger = new Logger('RoomRegistryService');
  private readonly rooms = new Map<string, RoomInfo>();

  private readonly startPort: number;
  private readonly endPort: number;
  private readonly defaultServerIp: string;

  constructor(private readonly configService: ConfigService) {
    this.startPort = Number(this.configService.get<number>('GAME_SERVER_START_PORT', 7777));
    this.endPort = Number(this.configService.get<number>('GAME_SERVER_END_PORT', 7877));
    this.defaultServerIp = this.configService.get<string>('GAME_SERVER_PUBLIC_IP', '127.0.0.1');

    this.logger.log(
      `[ROOM-REGISTRY] Khởi tạo RoomRegistry (Port Range: ${this.startPort} - ${this.endPort}, IP: ${this.defaultServerIp})`,
    );
  }

  /**
   * Cấp phát một phòng mới và gán cổng mạng khả dụng
   */
  createRoom(): RoomInfo | null {
    // 1. Tìm port còn trống trong dải port
    let allocatedPort: number | null = null;
    const usedPorts = new Set(Array.from(this.rooms.values()).map((r) => r.port));

    for (let p = this.startPort; p <= this.endPort; p++) {
      if (!usedPorts.has(p)) {
        allocatedPort = p;
        break;
      }
    }

    if (allocatedPort === null) {
      this.logger.warn(`[ROOM-REGISTRY] ❌ Hết cổng mạng khả dụng trong dải ${this.startPort}-${this.endPort}`);
      return null;
    }

    // 2. Sinh mã Room ID 6 ký tự Hex duy nhất
    let roomId: string;
    do {
      roomId = crypto.randomBytes(3).toString('hex').toUpperCase();
    } while (this.rooms.has(roomId));

    const room: RoomInfo = {
      roomId,
      serverIp: this.defaultServerIp,
      port: allocatedPort,
      status: 'Allocated',
      createdAt: new Date(),
    };

    this.rooms.set(roomId, room);
    this.logger.log(`[ROOM-REGISTRY] 🏠 Đã cấp phát Room [${roomId}] trên port ${allocatedPort}`);

    return room;
  }

  /**
   * Tra cứu thông tin phòng theo Room ID
   */
  getRoom(roomId: string): RoomInfo | null {
    if (!roomId) return null;
    return this.rooms.get(roomId.trim().toUpperCase()) ?? null;
  }

  /**
   * Lấy danh sách tất cả các phòng đang có theo thứ tự tạo
   */
  getAllRooms(): RoomInfo[] {
    return Array.from(this.rooms.values()).sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
  }

  /**
   * Xóa phòng và thu hồi port
   */
  removeRoom(roomId: string): boolean {
    if (!roomId) return false;
    const normalizedId = roomId.trim().toUpperCase();
    const existed = this.rooms.delete(normalizedId);
    if (existed) {
      this.logger.log(`[ROOM-REGISTRY] 🗑️ Đã xóa Room [${normalizedId}] khỏi registry`);
    }
    return existed;
  }
}

