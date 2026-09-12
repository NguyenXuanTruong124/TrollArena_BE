import { Module } from '@nestjs/common';
import { MapsService } from './maps.service';
import { AdminMapsController, MapsController } from './maps.controller';

@Module({
  controllers: [AdminMapsController, MapsController],
  providers: [MapsService],
  exports: [MapsService],
})
export class MapsModule {}
