import { Module } from '@nestjs/common';
import { AppVersionsService } from './app-versions.service';
import {
  AdminAppVersionsController,
  AppVersionsController,
} from './app-versions.controller';

@Module({
  controllers: [AdminAppVersionsController, AppVersionsController],
  providers: [AppVersionsService],
  exports: [AppVersionsService],
})
export class AppVersionsModule {}
