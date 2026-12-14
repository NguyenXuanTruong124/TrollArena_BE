import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

// Server-to-server connection. Local JWTs and browser headers never reach the VM.
export class RemoteServerManager {
  readonly origin: string | null;
  private readonly username: string;
  private readonly password: string;
  private session?: { token: string; expires: number };
  private signingIn?: Promise<string>;

  constructor(config: ConfigService) {
    const configured = config.get<string>('SERVER_MANAGER_REMOTE_URL')?.trim();
    this.username =
      config.get<string>('SERVER_MANAGER_REMOTE_USERNAME')?.trim() || '';
    this.password = config.get<string>('SERVER_MANAGER_REMOTE_PASSWORD') || '';
    this.origin = null;
    if (!configured) {
      if (this.username || this.password)
        throw new Error(
          'SERVER_MANAGER_REMOTE_URL is required with remote management credentials',
        );
      return;
    }
    try {
      const url = new URL(configured);
      // Plain HTTP is only useful for isolated loopback tests, never public credentials.
      if (
        !(
          url.protocol === 'https:' ||
          (url.protocol === 'http:' && url.hostname === '127.0.0.1')
        ) ||
        url.pathname !== '/' ||
        url.search ||
        url.hash ||
        url.username ||
        url.password
      )
        throw new Error();
      this.origin = url.origin;
    } catch {
      throw new Error(
        'SERVER_MANAGER_REMOTE_URL must be an HTTPS origin without a path or credentials (HTTP loopback is allowed for testing)',
      );
    }
    if (!this.username || !this.password)
      throw new Error(
        'Remote management requires SERVER_MANAGER_REMOTE_USERNAME and SERVER_MANAGER_REMOTE_PASSWORD on the backend only',
      );
  }

  connection() {
    return this.origin
      ? { mode: 'remote', target: this.origin }
      : { mode: 'local', target: 'This backend host' };
  }

  assertNotForwarded(hop: string | undefined) {
    if (this.origin && hop)
      throw new BadGatewayException(
        'Remote management forwarding loop detected',
      );
  }

  private async signIn(): Promise<string> {
    if (this.session && this.session.expires > Date.now() + 30000)
      return this.session.token;
    if (this.signingIn) return this.signingIn;
    this.signingIn = this.createSession();
    try {
      return await this.signingIn;
    } finally {
      this.signingIn = undefined;
    }
  }

  private async createSession(): Promise<string> {
    const response = await fetch(this.origin + '/api/auth/login', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', Origin: this.origin! },
      body: JSON.stringify({
        username: this.username,
        password: this.password,
        clientType: 'web',
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new ServiceUnavailableException(
        'Remote VM sign-in failed. Check server-side management credentials.',
      );
    }
    let value: any;
    try {
      value = await response.json();
    } catch (error) {
      if (
        error instanceof Error &&
        ['TimeoutError', 'AbortError'].includes(error.name)
      )
        throw error;
      throw new BadGatewayException(
        'Remote VM returned an invalid sign-in response',
      );
    }
    const token = value?.accessToken || value?.access_token;
    if (typeof token !== 'string' || token.length < 20 || token.length > 16000)
      throw new BadGatewayException(
        'Remote VM returned an invalid sign-in response',
      );
    // Expiry is used only for cache scheduling; the VM verifies the JWT on every request.
    let expires = Date.now() + 60000;
    try {
      const claims = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
      );
      if (typeof claims.exp === 'number' && Number.isFinite(claims.exp))
        expires = Math.min(claims.exp * 1000, Date.now() + 300000);
    } catch {
      /* A nonstandard token is cached briefly; authorization stays with the VM. */
    }
    this.session = { token, expires };
    return token;
  }

  async request(
    method: 'GET' | 'POST',
    route: string,
    body?: object,
    stream = false,
  ): Promise<any> {
    try {
      let token = await this.signIn();
      let response: Response | undefined;
      for (let attempt = 0; attempt < 2; attempt++) {
        response = await fetch(
          this.origin + '/api/admin/server-manager' + route.slice(4),
          {
            method,
            redirect: 'error',
            signal: AbortSignal.timeout(stream ? 600000 : 20000),
            headers: {
              Authorization: 'Bearer ' + token,
              Origin: this.origin!,
              'X-TrollArena-Manager-Hop': '1',
              ...(body === undefined
                ? {}
                : { 'Content-Type': 'application/json' }),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          },
        );
        if (response.status !== 401 || attempt === 1) break;
        await response.body?.cancel();
        // A rejected authentication has not executed the action. Never retry ambiguous network failures.
        this.session = undefined;
        token = await this.signIn();
      }
      if (!response!.ok) {
        const status = response!.status;
        await response!.body?.cancel();
        if (status === 401)
          throw new ServiceUnavailableException(
            'Remote VM sign-in failed. Check server-side management credentials.',
          );
        if (status === 403)
          throw new HttpException(
            'The configured VM account requires administrator access.',
            403,
          );
        if (status === 404)
          throw new BadGatewayException(
            'The remote BE does not provide the server management API.',
          );
        throw new HttpException(
          'Remote VM management request failed (HTTP ' + status + ')',
          status,
        );
      }
      if (stream) return response;
      try {
        return await response!.json();
      } catch (error) {
        if (
          error instanceof Error &&
          ['TimeoutError', 'AbortError'].includes(error.name)
        )
          throw error;
        throw new BadGatewayException(
          'Remote VM management returned an invalid response',
        );
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (
        error instanceof Error &&
        ['TimeoutError', 'AbortError'].includes(error.name)
      )
        throw new GatewayTimeoutException('Remote VM management timed out');
      throw new ServiceUnavailableException(
        'Remote VM management is unavailable',
      );
    }
  }
}
