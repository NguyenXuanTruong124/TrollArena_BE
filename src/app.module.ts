import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { AdminModule } from './admin/admin.module';
import { ShopModule } from './shop/shop.module';
import { InventoryModule } from './inventory/inventory.module';

@Module({
  imports: [
    // 1. ConfigModule load .env toàn cục
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    // 2. Prisma Database Module toàn cục
    PrismaModule,

    // 3. Feature Modules
    AuthModule,
    UsersModule,
    AdminModule,
    ShopModule,
    InventoryModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
