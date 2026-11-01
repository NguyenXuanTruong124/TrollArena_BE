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
import { MatchesModule } from './matches/matches.module';
import { MapsModule } from './maps/maps.module';
import { GameServersModule } from './game-servers/game-servers.module';
import { AppVersionsModule } from './app-versions/app-versions.module';
import { CurrencyModule } from './currency/currency.module';
import { PaymentsModule } from './payments/payments.module';
import { OtpModule } from './otp/otp.module';
import { ServerManagerModule } from './server-manager/server-manager.module';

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
    MatchesModule,
    MapsModule,
    GameServersModule,
    AppVersionsModule,
    CurrencyModule,
    PaymentsModule,
    OtpModule,
    ServerManagerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
