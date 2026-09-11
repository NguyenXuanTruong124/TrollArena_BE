import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();
    const { method, originalUrl } = req;
    const now = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const res = ctx.getResponse<Response>();
          const delay = Date.now() - now;
          this.logger.log(
            `🚀 [${method}] ${originalUrl} - Status: ${res.statusCode} (+${delay}ms)`,
          );
        },
        error: (err) => {
          const delay = Date.now() - now;
          const status = err.status || 500;
          this.logger.error(
            `💥 [${method}] ${originalUrl} - Status: ${status} (+${delay}ms) | Lỗi: ${err.message}`,
          );
        },
      }),
    );
  }
}
