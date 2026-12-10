const { test, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Global, Module, ValidationPipe } = require('@nestjs/common');
const { Test } = require('@nestjs/testing');
const { ConfigModule, ConfigService } = require('@nestjs/config');
const { PassportModule } = require('@nestjs/passport');
const { JwtService } = require('@nestjs/jwt');
const { SwaggerModule, DocumentBuilder } = require('@nestjs/swagger');
const {
  AdminServerManagerModule,
} = require('../dist/admin-server-manager/admin-server-manager.module');
const {
  AdminServerManagerService,
} = require('../dist/admin-server-manager/admin-server-manager.service');
const { JwtStrategy } = require('../dist/auth/strategies/jwt.strategy');
const { JwtAuthGuard } = require('../dist/auth/guards/jwt-auth.guard');
const { RolesGuard } = require('../dist/auth/guards/roles.guard');
const { LoggingInterceptor } = require('../dist/helpers/logging.interceptor');

const prefix = '/api/admin/server-manager';
const secret = 'fixture-signing-key-used-only-in-tests';
const jwt = new JwtService({ secret });
const token = (sub, claims = {}, options = {}) =>
  jwt.sign({ sub, clientType: 'web', ...claims }, options);
const calls = [],
  logs = [];
let agent, app, base, origin, config;
const id = 'a'.repeat(32);

before(async () => {
  agent = http.createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    calls.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body: text ? JSON.parse(text) : undefined,
    });
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/api/jobs/' + 'b'.repeat(32)) {
      res.writeHead(404);
      res.end('PRIVATE_AGENT_ERROR');
      return;
    }
    if (req.url === '/api/jobs/' + 'c'.repeat(32)) {
      res.end('PRIVATE_INVALID_JSON');
      return;
    }
    if (req.url === '/api/jobs/' + 'd'.repeat(32)) {
      res.writeHead(302, { Location: 'https://example.invalid/private' });
      res.end();
      return;
    }
    if (req.url.endsWith('/download')) {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Length', '8');
      res.end('zip-test');
      return;
    }
    if (req.url.startsWith('/api/env')) {
      res.end(
        JSON.stringify({ app: 'BE', env: 'DB_PASSWORD=PRIVATE_ENV_VALUE' }),
      );
      return;
    }
    if (req.url === '/api/jobs' && req.method === 'POST') {
      res.end(JSON.stringify({ id }));
      return;
    }
    res.end(
      JSON.stringify({ backend: true, rooms: [], id, status: 'Completed' }),
    );
  });
  await new Promise((resolve) => agent.listen(0, '127.0.0.1', resolve));
  origin = 'http://127.0.0.1:' + agent.address().port;
  config = new ConfigService({
    SERVER_MANAGER_AGENT_URL: origin,
    JWT_SECRET: secret,
  });
  const prisma = {
    users: {
      findUnique: async ({ where }) =>
        ['admin', 'player', 'disabled'].includes(where.id)
          ? {
              id: where.id,
              username: where.id,
              role: where.id === 'player' ? 'user' : 'admin',
              status: where.id === 'disabled' ? 'inactive' : 'active',
            }
          : null,
    },
  };
  class TestAuthModule {}
  Global()(TestAuthModule);
  Module({
    imports: [PassportModule.register({ defaultStrategy: 'jwt' })],
    providers: [
      JwtAuthGuard,
      RolesGuard,
      {
        provide: JwtStrategy,
        useFactory: () => new JwtStrategy(config, prisma),
      },
    ],
    exports: [PassportModule, JwtAuthGuard, RolesGuard],
  })(TestAuthModule);
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
      TestAuthModule,
      AdminServerManagerModule,
    ],
  })
    .overrideProvider(ConfigService)
    .useValue(config)
    .compile();
  app = module.createNestApplication();
  app.useLogger({
    log: (message) => logs.push(String(message)),
    error: (message) => logs.push(String(message)),
    warn: (message) => logs.push(String(message)),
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
  app.enableCors({
    origin: ['http://localhost:5173'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  });
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
after(async () => {
  mock.restoreAll();
  await app?.close();
  if (agent?.listening) {
    agent.closeAllConnections();
    await new Promise((r) => agent.close(r));
  }
});
async function request(
  path,
  { auth = token('admin'), method = 'GET', body, headers = {} } = {},
) {
  return fetch(base + prefix + path, {
    method,
    headers: {
      ...(auth ? { Authorization: 'Bearer ' + auth } : {}),
      ...headers,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('all management endpoints require a real JWT and DB administrator role before agent access', async () => {
  const before = calls.length;
  const routes = [
    { path: '/overview' },
    { path: '/env?app=BE' },
    { path: '/jobs/' + id },
    {
      path: '/jobs',
      method: 'POST',
      body: { target: 'GAME', action: 'Backup' },
    },
    { path: '/rooms/ABC123/close', method: 'POST', body: {} },
    { path: '/client-builds/test/download' },
  ];
  for (const [auth, expected] of [
    [null, 401],
    ['forged', 401],
    [token('admin', {}, { expiresIn: -1 }), 401],
    [token('disabled'), 401],
    [token('missing'), 401],
    [token('player', { role: 'admin' }), 403],
  ]) {
    for (const route of routes) {
      const denied = await request(route.path, { ...route, auth });
      assert.equal(denied.status, expected);
      assert.equal(denied.headers.get('cache-control'), 'no-store');
    }
  }
  assert.equal(calls.length, before);
});

test('admin can read overview, job status and private environment with no-store', async () => {
  for (const path of ['/overview', '/jobs/' + id, '/env?app=BE']) {
    const res = await request(path);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    const body = await res.json();
    if (path.startsWith('/env')) assert.match(body.env, /PRIVATE_ENV_VALUE/);
  }
  assert(calls.every((call) => call.headers.authorization === undefined));
});

test('queues the existing FE job contract, allowlists fields, and does not log secrets', async () => {
  const jobs = [
    { target: 'CLIENT', action: 'Branches' },
    { target: 'CLIENT', action: 'Build', branch: 'develop' },
    { target: 'GAME', action: 'Build', branch: 'develop', duration: 720 },
    { target: 'GAME', action: 'Deploy', version: 'build-1' },
    { target: 'GAME', action: 'Rollback', version: 'backup-1' },
    { target: 'GAME', action: 'Probe' },
    { target: 'BE', action: 'Deploy', branch: 'develop' },
    { target: 'FE', action: 'Status' },
    { target: 'BE', action: 'SaveEnv', env: 'PASSWORD=PRIVATE_POST_VALUE' },
    {
      target: 'GAME',
      action: 'SaveBackendConfig',
      backendUrl: 'http://127.0.0.1:3000',
      serverToken: 'PRIVATE_TOKEN_VALUE',
    },
  ];
  for (const body of jobs) {
    const res = await request('/jobs', { method: 'POST', body });
    assert.equal(res.status, 202);
    assert.equal((await res.json()).id, id);
    const last = calls.at(-1);
    assert.deepEqual(last.body, body);
    assert.equal(last.headers.origin, origin);
    assert.equal(last.headers['x-manager-action'], '1');
  }
  const ignored = await request('/jobs', {
    method: 'POST',
    body: { target: 'GAME', action: 'Probe', env: 'UNUSED_SECRET' },
  });
  assert.equal(ignored.status, 202);
  assert.deepEqual(calls.at(-1).body, { target: 'GAME', action: 'Probe' });
  for (const value of [
    'PRIVATE_POST_VALUE',
    'PRIVATE_TOKEN_VALUE',
    'PRIVATE_ENV_VALUE',
    'UNUSED_SECRET',
  ])
    assert(!logs.join('\n').includes(value));
});

test('rejects invalid actions, unknown fields and traversal before agent access', async () => {
  const count = calls.length;
  for (const body of [
    { target: 'CLIENT', action: 'SaveEnv', env: 'bad' },
    { target: '__proto__', action: 'Build' },
    { target: 'GAME', action: 'Build', branch: 'develop', duration: 1 },
    { target: 'GAME', action: 'Build', branch: 'develop', duration: '720' },
    { target: 'BE', action: 'Deploy', branch: '../../x' },
    { target: 'GAME', action: 'Deploy', version: '../x' },
    {
      target: 'GAME',
      action: 'SaveBackendConfig',
      backendUrl: 'https://user:pass@example.com',
    },
    {
      target: 'GAME',
      action: 'SaveBackendConfig',
      backendUrl: 'https://example.com/api',
    },
    {
      target: 'GAME',
      action: 'SaveBackendConfig',
      backendUrl: 'https://example.com',
      serverToken: 'short',
    },
    { target: 'BE', action: 'SaveEnv', env: 'x'.repeat(64001) },
    { target: 'GAME', action: 'Probe', agentUrl: 'https://attacker.invalid' },
  ]) {
    assert.equal(
      (await request('/jobs', { method: 'POST', body })).status,
      400,
    );
  }
  assert.equal((await request('/env?app=INVALID')).status, 400);
  assert.equal((await request('/jobs/invalid')).status, 400);
  assert.equal(
    (await request('/rooms/invalid/close', { method: 'POST', body: {} }))
      .status,
    400,
  );
  assert.equal(calls.length, count);
});

test('close room is forwarded and ZIP is streamed with safe download headers', async () => {
  const close = await request('/rooms/ABC123/close', {
    method: 'POST',
    body: {},
  });
  assert.equal(close.status, 200);
  assert.equal(calls.at(-1).url, '/api/rooms/ABC123/close');
  const zip = await request('/client-builds/release-1/download');
  assert.equal(zip.status, 200);
  assert.equal(zip.headers.get('content-type'), 'application/zip');
  assert.equal(zip.headers.get('content-length'), '8');
  assert.match(
    zip.headers.get('content-disposition'),
    /TrollArena-release-1-Windows.zip/,
  );
  assert.equal(await zip.text(), 'zip-test');
});

test('sanitizes upstream errors and refuses redirects', async () => {
  const missing = await request('/jobs/' + 'b'.repeat(32));
  assert.equal(missing.status, 404);
  assert(!(await missing.text()).includes('PRIVATE_AGENT_ERROR'));
  const invalid = await request('/jobs/' + 'c'.repeat(32));
  assert.equal(invalid.status, 502);
  assert(!(await invalid.text()).includes('PRIVATE_INVALID_JSON'));
  const redirect = await request('/jobs/' + 'd'.repeat(32));
  assert.equal(redirect.status, 503);
});

test('Swagger documents all existing FE management endpoints and JWT auth', async () => {
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('Fixture')
      .setVersion('1')
      .addBearerAuth(undefined, 'jwt')
      .build(),
  );
  for (const path of [
    '/overview',
    '/jobs/{id}',
    '/jobs',
    '/rooms/{id}/close',
    '/env',
    '/client-builds/{id}/download',
  ])
    assert(doc.paths[prefix + path]);
  assert.deepEqual(doc.paths[prefix + '/overview'].get.security, [{ jwt: [] }]);
  assert(doc.components.schemas.ManagerJobDto);
});

test('CORS preflight allows local FE without touching the agent', async () => {
  const count = calls.length;
  const res = await fetch(base + prefix + '/overview', {
    method: 'OPTIONS',
    headers: {
      Origin: 'http://localhost:5173',
      'Access-Control-Request-Method': 'GET',
      'Access-Control-Request-Headers': 'authorization',
    },
  });
  assert.equal(res.status, 204);
  assert.equal(
    res.headers.get('access-control-allow-origin'),
    'http://localhost:5173',
  );
  assert.equal(calls.length, count);
});

test('agent origin is server-controlled and loopback-only', () => {
  for (const value of [
    'https://api.example.com',
    'http://localhost:8787',
    'http://127.0.0.1:8787/api',
    'http://user:pass@127.0.0.1:8787',
    'http://127.0.0.1:8787?secret=x',
  ]) {
    assert.throws(
      () =>
        new AdminServerManagerService(
          new ConfigService({ SERVER_MANAGER_AGENT_URL: value }),
        ),
      /loopback origin/,
    );
  }
  assert.doesNotThrow(() => new AdminServerManagerService(new ConfigService()));
});

test('timeout and unavailable agent produce sanitized 504/503 without affecting BE startup', async () => {
  const service = app.get(AdminServerManagerService);
  mock.method(globalThis, 'fetch', async () => {
    const error = new Error('PRIVATE_TIMEOUT');
    error.name = 'TimeoutError';
    throw error;
  });
  await assert.rejects(
    service.overview(),
    (error) =>
      error.getStatus() === 504 && !error.message.includes('PRIVATE_TIMEOUT'),
  );
  mock.restoreAll();
  agent.closeAllConnections();
  await new Promise((resolve) => agent.close(resolve));
  const res = await request('/overview');
  assert.equal(res.status, 503);
  assert(!(await res.text()).includes(origin));
});
