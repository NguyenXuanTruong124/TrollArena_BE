import { Module } from '@nestjs/common';
import { UsersController, WalletController } from './users.controller';
import { UsersService } from './users.service';

@Module({
  controllers: [WalletController, UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
