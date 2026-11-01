import { ApiProperty } from '@nestjs/swagger';

export class RoomResponseDto {
  @ApiProperty({ description: 'Mã phòng (Room ID 6 ký tự hex)', example: 'A1B2C3' })
  roomId: string;

  @ApiProperty({ description: 'Địa chỉ IP của Game Server', example: '127.0.0.1' })
  serverIp: string;

  @ApiProperty({ description: 'Cổng kết nối mạng UDP của phòng', example: 7777 })
  port: number;

  @ApiProperty({ description: 'Trạng thái phòng', example: 'Starting' })
  status: string;

  @ApiProperty({ description: 'Thời điểm tạo phòng', example: '2026-11-02T01:00:00.000Z' })
  createdAt: Date;
}

export class ServerStatusResponseDto {
  @ApiProperty({ description: 'Mã phòng', example: 'A1B2C3' })
  roomId: string;

  @ApiProperty({ description: 'Cổng mạng của phòng', example: 7777 })
  port: number;

  @ApiProperty({ description: 'Tiến trình Unity Server có đang chạy không', example: true })
  processRunning: boolean;
}

export class CleanupResponseDto {
  @ApiProperty({ description: 'Mã phòng được yêu cầu dọn dẹp', example: 'A1B2C3' })
  roomId: string;

  @ApiProperty({ description: 'Trạng thái dọn dẹp', example: 'Cleanup scheduled' })
  status: string;
}

export class HealthResponseDto {
  @ApiProperty({ description: 'Trạng thái hoạt động', example: 'healthy' })
  status: string;

  @ApiProperty({ description: 'Thời gian hiện tại theo UTC', example: '2026-11-02T01:00:00.000Z' })
  timestamp: Date;
}

