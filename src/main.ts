import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './helpers/prisma-exception.filter';
import { LoggingInterceptor } from './helpers/logging.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');
  const configService = app.get(ConfigService);

  // 1. Prefix cho toàn bộ API (Khớp với /api/auth/... theo đặc tả)
  app.setGlobalPrefix('api');

  // 2. Bật CORS cho Unity & Web Dashboard
  app.enableCors({
    origin: '*',
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    credentials: true,
  });

  // 3. Validation Pipe toàn cục (class-validator)
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // 4. Logging Interceptor ghi log rõ ràng ra Terminal
  app.useGlobalInterceptors(new LoggingInterceptor());

  // 5. Exception Filter toàn cục cho Prisma
  app.useGlobalFilters(new PrismaExceptionFilter());

  // 6. Swagger Document Setup
  const swaggerConfig = new DocumentBuilder()
    .setTitle('TrollArena Game API')
    .setDescription('Tài liệu API hệ thống Game TrollArena (Auth, Shop, Matches, Users)')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        in: 'header',
      },
      'jwt',
    )
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  // 7. Lắng nghe Port
  const port = configService.get<number>('PORT', 3000);
  await app.listen(port);

  logger.log(`🎮 Game API Server đang chạy tại: http://localhost:${port}/api`);
  logger.log(`📚 Swagger Docs (Test API): http://localhost:${port}/docs`);
}

bootstrap();
