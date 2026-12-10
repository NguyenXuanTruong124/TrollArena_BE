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
import { AppVersionsModule } from './app-versions/app-versions.module';
import { CurrencyModule } from './currency/currency.module';
import { PaymentsModule } from './payments/payments.module';
import { OtpModule } from './otp/otp.module';
import { AdminServerManagerModule } from './admin-server-manager/admin-server-manager.module';
import { ServerManagerModule } from './server-manager/server-manager.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),

    PrismaModule,

    AuthModule,
    UsersModule,
    AdminModule,
    ShopModule,
    InventoryModule,
    MatchesModule,
    MapsModule,
    AppVersionsModule,
    CurrencyModule,
    PaymentsModule,
    OtpModule,
    ServerManagerModule,
    AdminServerManagerModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
