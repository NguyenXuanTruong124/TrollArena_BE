import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { ConfigModule } from '@nestjs/config';
import { AdminServerManagerController } from './admin-server-manager.controller';
import { AdminServerManagerService } from './admin-server-manager.service';

@Module({
  imports: [ConfigModule],
  controllers: [AdminServerManagerController],
  providers: [AdminServerManagerService],
})
export class AdminServerManagerModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((_req: Request, res: Response, next: NextFunction) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
      })
      .forRoutes(AdminServerManagerController);
  }
}
