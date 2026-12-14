import { ApiProperty } from '@nestjs/swagger';

export class RoomResponseDto {
  @ApiProperty({ description: 'Room ID (6 hex characters)', example: 'A1B2C3' })
  roomId: string;

  @ApiProperty({ description: 'Game Server IP address', example: '127.0.0.1' })
  serverIp: string;

  @ApiProperty({ description: 'UDP port of the room', example: 7777 })
  port: number;

  @ApiProperty({ description: 'Room status', example: 'Starting' })
  status: string;

  @ApiProperty({ description: 'Room creation timestamp', example: '2026-11-02T01:00:00.000Z' })
  createdAt: Date;
}

export class ServerStatusResponseDto {
  @ApiProperty({ description: 'Room ID', example: 'A1B2C3' })
  roomId: string;

  @ApiProperty({ description: 'Room network port', example: 7777 })
  port: number;

  @ApiProperty({ description: 'Whether Unity Server process is running', example: true })
  processRunning: boolean;
}

export class CleanupResponseDto {
  @ApiProperty({ description: 'Room ID requested for cleanup', example: 'A1B2C3' })
  roomId: string;

  @ApiProperty({ description: 'Cleanup status', example: 'Cleanup scheduled' })
  status: string;
}

export class HealthResponseDto {
  @ApiProperty({ description: 'Operational status', example: 'healthy' })
  status: string;

  @ApiProperty({ description: 'Current UTC timestamp', example: '2026-11-02T01:00:00.000Z' })
  timestamp: Date;
}

