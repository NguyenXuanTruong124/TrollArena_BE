import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>(
        'JWT_SECRET',
        'your-super-secret-key-at-least-32-chars!!',
      ),
    });
  }

  async validate(payload: any) {
    const user = await this.prisma.users.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        display_name: true,
        role: true,
        status: true,
        token_version: true,
      },
    });

    if (!user || (user.status && user.status.toLowerCase() === 'inactive')) {
      throw new UnauthorizedException('Account not found or has been deactivated (InActive)');
    }

    // Chỉ bắt buộc kiểm tra lệch token_version đối với Game Client (Single Device Login trong game)
    // Các phiên từ Web (nạp tiền / portal) không bị đá khi Game đăng nhập và ngược lại
    const isGameClient = (payload.clientType || 'game') === 'game';
    if (isGameClient && payload.tokenVersion !== undefined && payload.tokenVersion !== user.token_version) {
      throw new UnauthorizedException('SESSION_TERMINATED: Logged in from another device');
    }

    return {
      userId: user.id,
      username: user.username,
      displayName: user.display_name,
      role: user.role || 'user',
      clientType: payload.clientType || 'game',
    };
  }
}
