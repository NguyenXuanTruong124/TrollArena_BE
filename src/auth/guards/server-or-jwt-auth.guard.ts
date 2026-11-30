import { Injectable, ExecutionContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class ServerOrJwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const req = context.switchToHttp().getRequest();
    const serverToken = req.headers['x-server-token'] || req.headers['x-cleanup-token'];
    const expectedToken = this.configService.get<string>(
      'GAME_SERVER_CLEANUP_TOKEN',
      'trollarena_secure_cleanup_token_2026',
    );

    // Nếu gửi kèm server token chính xác (dành cho Dedicated Game Server)
    if (serverToken && expectedToken && serverToken === expectedToken) {
      req.user = { userId: 'game_server', role: 'game_server' };
      return true;
    }

    // Nếu không có server token thì xác thực qua JWT Bearer token bình thường
    return super.canActivate(context);
  }
}

