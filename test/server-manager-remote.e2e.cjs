const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {
  Global,
  Module,
  Controller,
  Post,
  Body,
  UnauthorizedException,
  ValidationPipe,
} = require('@nestjs/common');
const { Test } = require('@nestjs/testing');
const { ConfigModule, ConfigService } = require('@nestjs/config');
const { PassportModule, AuthGuard } = require('@nestjs/passport');
const passport = require('passport');
const { JwtService } = require('@nestjs/jwt');
const {
  AdminServerManagerModule,
} = require('../dist/admin-server-manager/admin-server-manager.module');
const {
  AdminServerManagerService,
} = require('../dist/admin-server-manager/admin-server-manager.service');
const {
  RemoteServerManager,
} = require('../dist/admin-server-manager/remote-server-manager');
const { JwtStrategy } = require('../dist/auth/strategies/jwt.strategy');
const { JwtAuthGuard } = require('../dist/auth/guards/jwt-auth.guard');
const { RolesGuard } = require('../dist/auth/guards/roles.guard');
const { LoggingInterceptor } = require('../dist/helpers/logging.interceptor');

const prefix = '/api/admin/server-manager',
  id = 'a'.repeat(32);
const localJwt = new JwtService({
  secret: 'local-fixture-secret-different-from-vm',
});
const vmJwt = new JwtService({
  secret: 'vm-fixture-secret-different-from-local',
});
const localToken = (role) => localJwt.sign({ sub: role, clientType: 'web' });
const calls = [],
  vmHeaders = [],
  logs = [];
let agent,
  vm,
  local,
  origin,
  localOrigin,
  settings,
  loginCount = 0,
  remoteRole = 'admin',
  rejectOnce = 0;

async function backend(values, jwt, remote = false) {
  const config = new ConfigService(values);
  const prisma = {
    users: {
      findUnique: async ({ where }) => {
        if (remote)
          return where.id === 'vm-operator'
            ? { id: where.id, role: remoteRole, status: 'active' }
            : null;
        return ['admin', 'player'].includes(where.id)
          ? {
              id: where.id,
              role: where.id === 'admin' ? 'admin' : 'user',
              status: 'active',
            }
          : null;
      },
    },
  };
  class AuthFixture {}
  Global()(AuthFixture);
  Module({
    imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
    providers: [
      remote
        ? { provide: JwtAuthGuard, useClass: AuthGuard('vm-fixture-jwt') }
        : JwtAuthGuard,
      RolesGuard,
      {
        provide: JwtStrategy,
        useFactory: () => {
          const strategy = new JwtStrategy(config, prisma);
          // Passport's registry is process-global. Give this second test app its own
          // name while retaining the actual JwtStrategy signature and DB validation.
          if (remote) passport.use('vm-fixture-jwt', strategy);
          return strategy;
        },
      },
    ],
    exports: [PassportModule, JwtAuthGuard, RolesGuard],
  })(AuthFixture);
  class LoginFixture {
    login(body) {
      if (remote) {
        loginCount++;
        if (
          body.username !== 'vm-operator' ||
          body.password !== 'PRIVATE_VM_FIXTURE_PASSWORD' ||
          body.clientType !== 'web'
        )
          throw new UnauthorizedException();
        return {
          accessToken: jwt.sign(
            { sub: 'vm-operator', clientType: 'web', jti: String(loginCount) },
            { expiresIn: 600 },
          ),
        };
      }
      if (
        body.username !== 'admin' ||
        body.password !== 'local-fixture-password'
      )
        throw new UnauthorizedException();
      return {
        accessToken: localToken('admin'),
        user: { id: 'admin', role: 'admin' },
      };
    }
  }
  Controller('auth')(LoginFixture);
  Post('login')(
    LoginFixture.prototype,
    'login',
    Object.getOwnPropertyDescriptor(LoginFixture.prototype, 'login'),
  );
  Body()(LoginFixture.prototype, 'login', 0);
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      AuthFixture,
      AdminServerManagerModule,
    ],
    controllers: [LoginFixture],
  })
    .overrideProvider(ConfigService)
    .useValue(config)
    .overrideGuard(JwtAuthGuard)
    .useClass(remote ? AuthGuard('vm-fixture-jwt') : JwtAuthGuard)
    .compile();
  const app = module.createNestApplication();
  app.useLogger({
    log: (m) => logs.push(String(m)),
    warn: (m) => logs.push(String(m)),
    error: (m) => logs.push(String(m)),
  });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new LoggingInterceptor());
  if (remote)
    app.use((req, res, next) => {
      if (req.path.startsWith(prefix)) {
        vmHeaders.push(req.headers);
        if (rejectOnce) {
          const status = rejectOnce;
          rejectOnce = 0;
          res.status(status).send('PRIVATE_REMOTE_ERROR');
          return;
        }
      }
      next();
    });
  await app.listen(0, '127.0.0.1');
  return app;
}

before(async () => {
  agent = http.createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    calls.push({
      route: req.url,
      method: req.method,
      headers: req.headers,
      body: text ? JSON.parse(text) : undefined,
    });
    if (req.url.endsWith('/download')) {
      res.setHeader('Content-Type', 'application/zip');
      res.end('zip-test');
      return;
    }
    res.setHeader('Content-Type', 'application/json');
    if (req.url.startsWith('/api/env')) {
      res.end(JSON.stringify({ env: 'PRIVATE_ENV_FIXTURE' }));
      return;
    }
    res.end(
      JSON.stringify({
        backend: true,
        rooms: [],
        id,
        status: 'Completed',
        result: { Branches: ['develop'] },
      }),
    );
  });
  await new Promise((r) => agent.listen(0, '127.0.0.1', r));
  vm = await backend(
    {
      JWT_SECRET: 'vm-fixture-secret-different-from-local',
      SERVER_MANAGER_AGENT_URL: 'http://127.0.0.1:' + agent.address().port,
    },
    vmJwt,
    true,
  );
  origin = await vm.getUrl();
  settings = {
    JWT_SECRET: 'local-fixture-secret-different-from-vm',
    SERVER_MANAGER_REMOTE_URL: origin,
    SERVER_MANAGER_REMOTE_USERNAME: 'vm-operator',
    SERVER_MANAGER_REMOTE_PASSWORD: 'PRIVATE_VM_FIXTURE_PASSWORD',
  };
  local = await backend(settings, localJwt);
  localOrigin = await local.getUrl();
});
after(async () => {
  await local?.close();
  await vm?.close();
  if (agent?.listening) {
    agent.closeAllConnections();
    await new Promise((r) => agent.close(r));
  }
});
async function request(
  route,
  { token = localToken('admin'), method = 'GET', body, headers = {} } = {},
) {
  return fetch(localOrigin + prefix + route, {
    method,
    headers: {
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...headers,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('local JWT and local DB administrator role are required before any VM access', async () => {
  const start = calls.length;
  for (const [token, expected] of [
    [null, 401],
    ['forged', 401],
    [localToken('player'), 403],
  ]) {
    const r = await request('/overview', { token });
    assert.equal(r.status, expected);
    assert.equal(r.headers.get('cache-control'), 'no-store');
    await r.body.cancel();
  }
  assert.equal(calls.length, start);
  assert.equal(loginCount, 0);
});
test('local BE reaches a real VM NestJS controller with an independent VM JWT and private agent', async () => {
  const r = await request('/overview');
  assert.equal(
    r.status,
    200,
    JSON.stringify({
      error: r.status === 200 ? undefined : await r.clone().json(),
      loginCount,
      lastLogs: logs.slice(-4),
    }),
  );
  const data = await r.json();
  assert.equal(data.backend, true);
  assert.deepEqual(data.managementConnection, {
    mode: 'remote',
    target: origin,
  });
  assert.equal(loginCount, 1);
  assert.equal(vmHeaders.at(-1)['x-trollarena-manager-hop'], '1');
  assert.equal(
    vmJwt.verify(vmHeaders.at(-1).authorization.slice(7)).sub,
    'vm-operator',
  );
  assert.equal(calls.at(-1).headers.authorization, undefined);
});
test('job actions, polling, environment and ZIP retain the native contract through both backends', async () => {
  let r = await request('/jobs', {
    method: 'POST',
    body: { target: 'GAME', action: 'Branches' },
  });
  assert.equal(r.status, 202);
  assert.equal((await r.json()).id, id);
  assert.deepEqual(calls.at(-1).body, { target: 'GAME', action: 'Branches' });
  r = await request('/jobs/' + id);
  assert.equal((await r.json()).status, 'Completed');
  r = await request('/env?app=BE');
  assert.equal((await r.json()).env, 'PRIVATE_ENV_FIXTURE');
  r = await request('/client-builds/fixture/download');
  assert.equal(r.headers.get('content-type'), 'application/zip');
  assert.equal(await r.text(), 'zip-test');
  r = await request('/rooms/ABC123/close', { method: 'POST', body: {} });
  assert.equal(r.status, 200);
  await r.body.cancel();
  assert.equal(loginCount, 1);
});
test('invalid payloads and traversal are rejected locally and never cause VM work', async () => {
  const count = vmHeaders.length;
  for (const body of [
    { target: 'GAME', action: 'Branches', url: 'http://attacker.invalid' },
    { target: 'GAME', action: 'Build', branch: '../main', duration: 720 },
  ]) {
    const r = await request('/jobs', { method: 'POST', body });
    assert.equal(r.status, 400);
    await r.body.cancel();
  }
  const r = await request('/env?app=INVALID');
  assert.equal(r.status, 400);
  await r.body.cancel();
  assert.equal(vmHeaders.length, count);
});
test('VM role is checked independently and its denial does not grant access through local admin', async () => {
  const count = calls.length;
  remoteRole = 'user';
  try {
    const r = await request('/overview');
    assert.equal(r.status, 403);
    assert.match((await r.json()).message, /VM account requires administrator/);
  } finally {
    remoteRole = 'admin';
  }
  assert.equal(calls.length, count);
});
test('a rejected VM session renews once without duplicating an executed POST', async () => {
  const count = calls.length,
    logins = loginCount;
  rejectOnce = 401;
  const r = await request('/jobs', {
    method: 'POST',
    body: { target: 'GAME', action: 'Branches' },
  });
  assert.equal(r.status, 202);
  await r.body.cancel();
  assert.equal(loginCount, logins + 1);
  assert.equal(calls.length, count + 1);
});
test('a forwarding loop is refused before making another VM call', async () => {
  const count = vmHeaders.length;
  const r = await request('/overview', {
    headers: { 'X-TrollArena-Manager-Hop': '1' },
  });
  assert.equal(r.status, 502);
  assert.match((await r.json()).message, /forwarding loop/);
  assert.equal(vmHeaders.length, count);
});
test('VM sign-in failure is scoped to management and never leaks credentials or logs out local auth', async () => {
  const service = new AdminServerManagerService(
    new ConfigService({
      ...settings,
      SERVER_MANAGER_REMOTE_PASSWORD: 'PRIVATE_WRONG_PASSWORD',
    }),
  );
  await assert.rejects(
    service.overview(),
    (e) => e.getStatus() === 503 && !e.message.includes('PRIVATE_'),
  );
  const r = await request('/overview');
  assert.equal(r.status, 200);
  await r.body.cancel();
});
test('upstream errors, missing API and redirects are sanitized; redirects are never followed', async () => {
  for (const [status, expected] of [
    [503, 503],
    [404, 502],
    [302, 503],
  ]) {
    const count = calls.length;
    rejectOnce = status;
    const r = await request('/overview');
    assert.equal(r.status, expected);
    assert(!JSON.stringify(await r.json()).includes('PRIVATE_REMOTE_ERROR'));
    assert.equal(calls.length, count);
  }
});
test('remote origin and credentials are server-controlled; public plaintext and URL credentials are refused', () => {
  for (const url of [
    'http://example.com',
    'https://user:pass@example.com',
    'https://example.com/path',
    'https://example.com?token=x',
  ])
    assert.throws(
      () =>
        new RemoteServerManager(
          new ConfigService({ ...settings, SERVER_MANAGER_REMOTE_URL: url }),
        ),
    );
  assert.throws(
    () =>
      new RemoteServerManager(
        new ConfigService({ SERVER_MANAGER_REMOTE_URL: 'https://example.com' }),
      ),
  );
  assert.throws(
    () =>
      new RemoteServerManager(
        new ConfigService({ SERVER_MANAGER_REMOTE_USERNAME: 'orphan' }),
      ),
  );
});
test('concurrent management reads share one VM sign-in and secrets stay out of logs and overview', async () => {
  const service = new AdminServerManagerService(new ConfigService(settings)),
    count = loginCount;
  const overviews = await Promise.all(
    Array.from({ length: 6 }, () => service.overview()),
  );
  assert.equal(loginCount, count + 1);
  assert(!JSON.stringify(overviews).includes('PRIVATE_VM_FIXTURE_PASSWORD'));
  assert(!logs.join('\n').includes('PRIVATE_'));
  assert(!logs.join('\n').includes(vmHeaders.at(-1).authorization));
});

test('VM connectivity failures and timeouts become scoped 503/504 responses', async () => {
  const original = globalThis.fetch;
  try {
    for (const [error, status] of [
      [new TypeError('PRIVATE_CONNECTION_DETAILS'), 503],
      [new DOMException('PRIVATE_TIMEOUT_DETAILS', 'TimeoutError'), 504],
    ]) {
      globalThis.fetch = async () => {
        throw error;
      };
      const service = new AdminServerManagerService(
        new ConfigService(settings),
      );
      await assert.rejects(
        service.overview(),
        (e) => e.getStatus() === status && !e.message.includes('PRIVATE_'),
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
