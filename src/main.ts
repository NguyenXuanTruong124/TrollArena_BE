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
  // Đọc danh sách origin cho phép từ biến môi trường: FRONTEND_URL, CLIENT_URL, CORS_ORIGINS
  const envOrigins = [
    configService.get<string>('FRONTEND_URL', ''),
    configService.get<string>('CLIENT_URL', ''),
    configService.get<string>('CORS_ORIGINS', ''),
  ]
    .flatMap((val) => val.split(','))
    .map((url) => url.trim().replace(/\/+$/, ''))
    .filter((url) => url.length > 0);

  // Loại bỏ trùng lặp
  const allowedOrigins = Array.from(new Set(envOrigins));

  app.enableCors({
    origin: (requestOrigin, callback) => {
      // Cho phép request không có origin (Unity native build, mobile app, cURL, Postman, server-to-server webhook)
      if (!requestOrigin) {
        return callback(null, true);
      }

      const normalizedOrigin = requestOrigin.replace(/\/+$/, '');
      const isAllowed = allowedOrigins.some((allowed) => {
        const normalizedAllowed = allowed.replace(/\/+$/, '');
        return (
          normalizedAllowed === '*' ||
          normalizedAllowed.toLowerCase() === normalizedOrigin.toLowerCase()
        );
      });

      if (isAllowed) {
        return callback(null, true);
      }

      logger.warn(`🚫 CORS blocked request from origin: ${requestOrigin}`);
      return callback(new Error(`Origin ${requestOrigin} not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Accept',
      'X-Requested-With',
      'Origin',
    ],
    credentials: true,
    preflightContinue: false,
    optionsSuccessStatus: 204,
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
  const port = configService.get<number>('PORT', 3000);
  const host = configService.get<string>('HOST', '0.0.0.0');

  // Swagger servers chỉ lấy các URL Backend API (lọc bỏ các port frontend nếu có)
  const rawSwaggerServers = configService
    .get<string>(
      'SWAGGER_SERVERS',
      configService.get<string>('CORS_ORIGINS', ''),
    )
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(
      (s) => s.length > 0 && !s.includes(':5173') && !s.includes(':5174'),
    );

  const swaggerServers =
    rawSwaggerServers.length > 0
      ? rawSwaggerServers
      : [`http://localhost:${port}`];

  let swaggerBuilder = new DocumentBuilder()
    .setTitle('TrollArena Game API')
    .setDescription(
      'TrollArena Game System API Documentation (Auth, Shop, Matches, Users, Payments)',
    )
    .setVersion('1.0');

  swaggerServers.forEach((url) => {
    swaggerBuilder = swaggerBuilder.addServer(url);
  });

  swaggerBuilder = swaggerBuilder.addBearerAuth(
    {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      name: 'Authorization',
      in: 'header',
    },
    'jwt',
  );

  const swaggerConfig = swaggerBuilder.build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document, {
    customJsStr: `
      // Tự động chọn server khớp với URL đang truy cập
      (function autoSelectServer() {
        const trySelect = () => {
          const select = document.querySelector('.servers select');
          if (!select) { setTimeout(trySelect, 300); return; }

          const origin = window.location.origin;
          const match = Array.from(select.options).find(
            (opt) => origin === opt.value || origin.startsWith(opt.value)
          );
          if (match && select.value !== match.value) {
            select.value = match.value;
            select.dispatchEvent(new Event('change'));
          }
        };
        // Chờ Swagger UI render xong
        window.addEventListener('load', () => setTimeout(trySelect, 800));
      })();
    `,
  });

  // 7. Lắng nghe Port trên tất cả các network interfaces (0.0.0.0)
  await app.listen(port, host);

  logger.log(`🎮 Game API Server đang chạy tại:`);
  swaggerServers.forEach((url) => logger.log(`   - ${url}/api`));
  logger.log(`📚 Swagger Docs:`);
  swaggerServers.forEach((url) => logger.log(`   - ${url}/docs`));
  logger.log(`🌐 CORS Allowed Origins: ${allowedOrigins.join(', ')}`);
}

bootstrap();
