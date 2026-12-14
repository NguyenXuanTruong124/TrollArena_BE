import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  HttpException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  StreamableFile,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Readable } from 'node:stream';
import { ManagerJobDto, TARGET_ACTIONS } from './manager-job.dto';
import { RemoteServerManager } from './remote-server-manager';

@Injectable()
export class AdminServerManagerService {
  private readonly origin: string;
  private readonly remote: RemoteServerManager;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.remote = new RemoteServerManager(config);
    try {
      const url = new URL(
        config.get<string>('SERVER_MANAGER_AGENT_URL') ||
          'http://127.0.0.1:8787',
      );
      if (
        url.protocol !== 'http:' ||
        url.hostname !== '127.0.0.1' ||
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
        'SERVER_MANAGER_AGENT_URL must be an HTTP loopback origin without a path or credentials',
      );
    }
  }

  private valid(value: unknown, pattern: RegExp, field: string): string {
    if (typeof value !== 'string' || !pattern.test(value))
      throw new BadRequestException('Invalid ' + field);
    return value;
  }

  private async request(
    method: 'GET' | 'POST',
    route: string,
    body?: object,
    stream = false,
  ): Promise<any> {
    if (this.remote.origin)
      return this.remote.request(method, route, body, stream);
    try {
      const response = await fetch(this.origin + route, {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(stream ? 600000 : 20000),
        headers:
          method === 'POST'
            ? {
                Origin: this.origin,
                'X-Manager-Action': '1',
                'Content-Type': 'application/json',
              }
            : {},
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        // Agent response bodies may contain logs/configuration. Never expose them as errors.
        throw new HttpException(
          'Server management request failed (HTTP ' + response.status + ')',
          response.status,
        );
      }
      if (stream) return response;
      try {
        return await response.json();
      } catch (error) {
        if (
          error instanceof Error &&
          ['TimeoutError', 'AbortError'].includes(error.name)
        )
          throw error;
        throw new BadGatewayException(
          'Server management agent returned an invalid response',
        );
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (
        error instanceof Error &&
        ['TimeoutError', 'AbortError'].includes(error.name)
      )
        throw new GatewayTimeoutException('Server management agent timed out');
      throw new ServiceUnavailableException(
        'Server management agent is unavailable',
      );
    }
  }

  assertNotForwarded(hop: string | undefined) {
    this.remote.assertNotForwarded(hop);
  }
  async overview() {
    const value = await this.request('GET', '/api/overview');
    return { ...value, managementConnection: this.remote.connection() };
  }
  job(id: string) {
    this.valid(id, /^[a-f0-9]{32}$/, 'job id');
    return this.request('GET', '/api/jobs/' + id);
  }
  environment(app: string) {
    this.valid(app, /^(BE|FE)$/, 'app');
    return this.request('GET', '/api/env?app=' + app);
  }
  closeRoom(id: string) {
    this.valid(id, /^[A-Z0-9]{6}$/, 'room id');
    return this.request('POST', '/api/rooms/' + id + '/close', {});
  }
  submit(input: ManagerJobDto) {
    const actions: readonly string[] | undefined =
      Object.prototype.hasOwnProperty.call(TARGET_ACTIONS, input.target)
        ? TARGET_ACTIONS[input.target]
        : undefined;
    if (!actions?.includes(input.action))
      throw new BadRequestException('Invalid target/action combination');
    const { target, action } = input;
    // Construct an allowlisted payload; browser-supplied URLs, headers and extra fields never pass through.
    const body: Record<string, unknown> = { target, action };
    if (action === 'Build' || (action === 'Deploy' && target !== 'GAME')) {
      const branch = this.valid(
        input.branch,
        /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,150}$/,
        'branch',
      );
      if (branch.includes('..'))
        throw new BadRequestException('Invalid branch');
      body.branch = branch;
    }
    if (target === 'GAME' && action === 'Build') {
      if (
        !Number.isInteger(input.duration) ||
        input.duration! < 30 ||
        input.duration! > 7200
      )
        throw new BadRequestException('Invalid match duration');
      body.duration = input.duration;
    }
    if (target === 'GAME' && ['Deploy', 'Rollback'].includes(action))
      body.version = this.valid(
        input.version,
        /^[a-zA-Z0-9_-]{1,90}$/,
        'version',
      );
    if (action === 'SaveEnv') {
      if (typeof input.env !== 'string' || input.env.length > 64000)
        throw new BadRequestException('Invalid environment content');
      body.env = input.env;
    }
    if (action === 'SaveBackendConfig') {
      try {
        const url = new URL(input.backendUrl!);
        if (
          !['http:', 'https:'].includes(url.protocol) ||
          url.pathname !== '/' ||
          url.search ||
          url.hash ||
          url.username ||
          url.password
        )
          throw new Error();
        body.backendUrl = url.origin;
      } catch {
        throw new BadRequestException(
          'Backend URL must be an HTTP(S) origin without a path or credentials',
        );
      }
      body.serverToken = input.serverToken || '';
    }
    return this.request('POST', '/api/jobs', body);
  }

  async download(id: string): Promise<StreamableFile> {
    this.valid(id, /^[a-zA-Z0-9_-]{1,90}$/, 'build id');
    const response: globalThis.Response = await this.request(
      'GET',
      '/api/client-builds/' + id + '/download',
      undefined,
      true,
    );
    if (
      !response.body ||
      response.headers.get('content-type')?.split(';')[0] !== 'application/zip'
    ) {
      await response.body?.cancel();
      throw new BadGatewayException(
        'Server management agent did not return a ZIP build',
      );
    }
    const lengthHeader = response.headers.get('content-length');
    const length =
      lengthHeader && /^\d+$/.test(lengthHeader)
        ? Number(lengthHeader)
        : undefined;
    return new StreamableFile(Readable.fromWeb(response.body as any), {
      type: 'application/zip',
      disposition: 'attachment; filename="TrollArena-' + id + '-Windows.zip"',
      ...(length !== undefined && Number.isSafeInteger(length)
        ? { length }
        : {}),
    });
  }
}
