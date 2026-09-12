import { Module } from '@nestjs/common';
import { GameServersService } from './game-servers.service';
import {
  AdminGameServersController,
  GameServersController,
} from './game-servers.controller';

@Module({
  controllers: [AdminGameServersController, GameServersController],
  providers: [GameServersService],
  exports: [GameServersService],
})
export class GameServersModule {}
