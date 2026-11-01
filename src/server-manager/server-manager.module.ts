import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  RoomsController,
  InternalRoomsController,
  HealthController,
} from './server-manager.controller';
import { RoomRegistryService } from './services/room-registry.service';
import { ServerProcessManagerService } from './services/server-process-manager.service';

@Module({
  imports: [ConfigModule],
  controllers: [RoomsController, InternalRoomsController, HealthController],
  providers: [RoomRegistryService, ServerProcessManagerService],
  exports: [RoomRegistryService, ServerProcessManagerService],
})
export class ServerManagerModule {}

