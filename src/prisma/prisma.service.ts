import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor(configService: ConfigService) {
    const user =
      configService.get<string>('DB_USER') ||
      configService.get<string>('DB_USERNAME');
    const password = configService.get<string>('DB_PASSWORD')
      ? encodeURIComponent(configService.get<string>('DB_PASSWORD')!)
      : '';
    const host = configService.get<string>('DB_HOST');
    const port = configService.get<number>('DB_PORT');
    const dbName =
      configService.get<string>('DB_NAME') ||
      configService.get<string>('DB_DATABASE');

    const databaseUrl =
      configService.get<string>('DATABASE_URL') ||
      `postgresql://${user}:${password}@${host}:${port}/${dbName}?schema=public`;

    super({
      datasources: {
        db: {
          url: databaseUrl,
        },
      },
    });
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
