import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './helpers/prisma-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new Logger('Bootstrap');
  const configService = app.get(ConfigService);

  // 1. Prefix cho toàn bộ API
  app.setGlobalPrefix('api/v1');

  // 2. Bật CORS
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

  // 4. Exception Filter toàn cục cho Prisma
  app.useGlobalFilters(new PrismaExceptionFilter());

  // 5. Swagger Document Setup
  const swaggerConfig = new DocumentBuilder()
    .setTitle('TrollArena API')
    .setDescription('Tài liệu API hệ thống TrollArena')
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

  // 6. Lắng nghe Port
  const port = configService.get<number>('PORT', 3000);
  await app.listen(port);

  logger.log(`🚀 Server đang chạy tại: http://localhost:${port}/api/v1`);
  logger.log(`📚 Swagger Docs tại: http://localhost:${port}/docs`);
}

bootstrap();
