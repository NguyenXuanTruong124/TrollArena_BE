# Server management API

The BE now provides the same management contract used by the FE under
`/api/admin/server-manager`. The NestJS controller is registered in AppModule
and documented in Swagger under **Admin Server Manager**.

## Configuration and deployment

Run BE on the VM that hosts the existing management agent and workers.
`SERVER_MANAGER_AGENT_URL` defaults to `http://127.0.0.1:8787`; setting it is
optional for the current VM. Only an HTTP `127.0.0.1` origin is accepted.
The agent port stays private. No database schema changes or Unity rebuilds are needed.
The controller becoming available requires building and deploying this BE version;
merging code alone does not update the running VM.

A BE running on a developer laptop does not have access to the VM's loopback
agent. A local FE should call the **public BE on the VM**, not a local BE.
Use the FE `dev:vm` mode or configure the FE's API base accordingly.
For direct browser requests, add the exact FE origin to the BE CORS configuration.

The existing VM relay gateway may still intercept this prefix using
`SERVER_MANAGER_WEB_BRIDGE_V1`. That legacy bridge remains compatible and does
not prevent the new endpoints from existing in NestJS, but those public requests
will keep using the bridge until routing is migrated. After deploying BE:

1. Verify the paths appear in BE `/docs-json`, and a direct unauthenticated call
   to `http://127.0.0.1:3000/api/admin/server-manager/overview` returns **401**, not 404.
2. During an idle maintenance window, back up the gateway and remove its old
   management-prefix interception so its normal HTTP upstream forwards to BE.
   Preserve the room relay hooks and all UDP behavior.
3. Verify public unauthenticated requests return 401, non-admin requests return
   403, and a VM admin can read overview. Check job polling and ZIP downloads too.

Do not expose the agent port or bypass authentication to migrate routing.
This repository change does not automatically edit or restart the existing gateway.

## Authentication

Send `Authorization: Bearer <access token>` from normal BE login. The existing
JWT strategy verifies the signature and reads account status/role from the DB;
all routes require role `admin`. No browser-provided role or agent URL is trusted.
The browser token is never forwarded to the private agent. Responses use `no-store`.

## Endpoints

- `GET /api/admin/server-manager/overview`: VM health, rooms, deployed versions and builds.
- `GET /api/admin/server-manager/jobs/:id`: job status and sanitized worker logs.
- `POST /api/admin/server-manager/jobs`: queue a job; returns **202** and its job id.
- `POST /api/admin/server-manager/rooms/:id/close`: close a room; returns **200**.
- `GET /api/admin/server-manager/env?app=BE` (or `FE`): private saved configuration.
- `GET /api/admin/server-manager/client-builds/:id/download`: stream a Release ZIP.

For example, queue a branch-list request with this JSON body, then poll the job:

```json
{ "target": "GAME", "action": "Branches" }
```

Targets/actions follow the existing FE contract:

- CLIENT: Branches, Build.
- GAME: Branches, Build, Deploy, Backup, Rollback, Probe, SaveBackendConfig.
- BE/FE: Branches, Deploy, Rollback, Status, SaveEnv.

Build and BE/FE Deploy require `branch`. GAME Build also requires integer
`duration` (30-7200 seconds). GAME Deploy/Rollback require `version`.
SaveEnv requires `env` and only saves it; deploy separately to apply it.
SaveBackendConfig requires an HTTP(S) origin in `backendUrl`; optional empty
`serverToken` keeps the existing token. Configuration payloads are never logged.

Invalid jobs/parameters return 400. Agent failures return sanitized HTTP errors;
connection failures return 503 and timeouts return 504. Job execution failures
remain in the job status returned by the worker, as in the existing FE workflow.

## Verification

Run `npm run test:manager-api`. This builds real NestJS output and exercises HTTP
routes, JWT/DB role checks, validation, log redaction, CORS, Swagger, streaming and
unavailable-agent behavior with an isolated HTTP agent fixture. It does not
connect to a real DB or perform any VM build/deploy/room operations.
