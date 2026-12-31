# SecureOps – Human-in-the-Loop MCP Server

[![M8ven Score](https://m8ven.ai/badge/mcp/pathanrasheedkhan-mcp-server-human-in-a-loop-23xsym?v=50a47533e3db35cc4f37588c2f06e7bd)](https://m8ven.ai/mcp/pathanrasheedkhan-mcp-server-human-in-a-loop-23xsym?s=readme)



## Requestid = Met1121218
## password = met1121218met1121218


## Running SecureOps MCP Server Locally


### 1. Clone the Repository

Clone the SecureOps MCP repository and navigate into the project directory:

```bash
git clone <your-repository-url>
cd secureops-mcp
```

### 2. Start the Services

Open **three separate terminal windows** in the project directory and run one command in each terminal.

**Terminal 1 – MCP Server**
```bash
npm run dev:server
```

**Terminal 2 – Backend API**
```bash
npm.cmd run dev:api
```

**Terminal 3 – Frontend Dashboard**
```bash
npm run dev
```

Keep all three terminals running while using the application.

### 3. Connect SecureOps MCP to ChatGPT

Configure the local MCP server in ChatGPT:

1. Open ChatGPT **Settings**.
2. Navigate to the **Apps / Plugins** section and find the MCP server configuration option.
3. Add a new MCP server.
4. Set the server location to your local clone of the `secureops-mcp` repository.
5. Select **STDIO** as the connection type.
6. Leave the environment variables blank unless your configuration requires them.
7. Save the configuration.

### 4. Use SecureOps with ChatGPT

Once configured and connected, ChatGPT can access the tools exposed by your local SecureOps MCP server.

You can then interact with SecureOps through ChatGPT while the local services are running.
# SecureOps MCP

SecureOps is a human-in-the-loop execution simulator. Its REST API records approval decisions and simulated execution outcomes; it does not deploy to real cloud infrastructure.

## Railway Free deployment

This repository is prepared for Railway Free with a static Railway Website for the dashboard and a single-replica API container. The API uses a Railway volume mounted at `/data`; `SECUREOPS_DB_PATH=/data/secureops.db` keeps SQLite and revoked sessions on persistent storage. The MCP server remains a local STDIO process and is not part of the hosted services.

### API service

Create a Railway service from this repository and use the root directory `/`. Railway will build the repository's root `Dockerfile`. Attach one Railway volume to the API service with mount path `/data` before the first deployment. Do not configure a pre-deploy migration command. The container start command runs `npm run db:migrate` and only then starts the API; Railway mounts `/data` before starting the container.

Set these service variables in Railway (replace example origins and enter secrets directly in Railway; never commit them):

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` |
| `SECUREOPS_DB_PATH` | `/data/secureops.db` |
| `SECUREOPS_AUTH_SECRET` | A unique random secret of at least 32 characters |
| `SECUREOPS_REVIEWER_ID` | Your chosen reviewer login ID |
| `SECUREOPS_REVIEWER_PASSWORD` | A unique password of at least 16 characters |
| `SECUREOPS_CORS_ORIGIN` | Exact HTTPS origin of the dashboard, with no trailing slash, e.g. `https://secureops-dashboard.up.railway.app` |
| `PORT` | Leave unset; Railway supplies it |

Railway injects `PORT`, and the API listens on that value. Do not hardcode `PORT` in Railway service variables. Locally, omit `PORT` to use `3001`, or set `PORT=3001` as an explicit local override.

In API service settings, generate a public Railway domain, enable HTTPS (Railway's generated domains use managed HTTPS), set the health check path to `/health`, and set the replica count to **1**. Do not add a pre-deploy command. The domain will be used as the dashboard API base URL.

### Dashboard Website

Create a Railway **Website** service from the same repository. Set:

| Setting | Value |
| --- | --- |
| Root directory | `/apps/dashboard` |
| Build command | `npm ci && npm run build` |
| Output directory | `dist` |
| Website type | Static site |
| Fallback file | `index.html` |
| `VITE_SECUREOPS_API_BASE_URL` build variable | Exact HTTPS API origin, e.g. `https://secureops-api.up.railway.app` |

Generate the Website's Railway domain and copy its exact HTTPS origin to the API's `SECUREOPS_CORS_ORIGIN`. Both generated origins use Railway's `up.railway.app` site, which preserves the browser's `SameSite=Strict` cookie context. Keep the two origins HTTPS and do not use unrelated hosting domains. The dashboard build variable is public configuration; never put a credential or signing secret there.

The application continues to require exact-origin credentialed CORS and the `Origin` header for mutations. Authenticated mutations still require the session-bound `X-CSRF-Token`. Reviewer cookies remain HTTP-only, Secure in production, and `SameSite=Strict`; logout revocation remains in SQLite. Railway's HTTPS endpoint provides TLS in transit.

### Deploy commands and migrations

Railway builds the API image from the root Dockerfile. For a local build equivalent, run `npm ci` and `npm run build:api`. On Railway, migration execution is part of container startup, not build or pre-deploy: attach `/data` first, set `SECUREOPS_DB_PATH`, then deploy. `drizzle-kit migrate` reads the same path as the API, and the command must succeed before `npm start` is executed. On each later restart or deployment, Drizzle applies any unapplied committed migrations before serving requests.

For the dashboard, Railway runs the build command from `/apps/dashboard`. `npm ci && npm run build` writes the static files to `/apps/dashboard/dist`; Railway publishes `dist`.

Railway Free services can sleep and wake on requests, so the first API request after inactivity can be delayed. The Free plan currently has one 0.5 GB volume and $5/month of usage credit; services stop when the credit is exhausted. Keep this SQLite deployment at one API replica. The volume provides persistence, not database replication or high availability.

### SQLite backup and recovery

Keep a private backup outside the Railway volume and restrict access: the database includes reviewer session revocation records and audit data. Use a consistent SQLite backup before upgrades or regularly:

1. Stop/restart maintenance writes by temporarily pausing API traffic, then stop the API service so SQLite can close and checkpoint its WAL state.
2. With the Railway CLI linked to the correct project, environment, and API volume, download the database: `railway volume files download /secureops.db ./secureops-backup.db`.
3. Store the backup securely outside the repository. Verify it is non-empty and retain a dated copy. Do not commit it.
4. Resume the API after the backup completes.

To recover, stop the API service first. Upload the chosen backup to the mounted volume as `/secureops.db` using `railway volume files upload ./secureops-backup.db /secureops.db`. Start the API service; the normal startup migration command will bring the restored database forward to the migrations present in the deployed code. Confirm `/health` responds and verify expected dashboard data before restoring normal traffic. Keep a copy of the pre-recovery database until recovery is confirmed. Railway volume snapshots can provide an additional recovery path where available, but do not replace an independent SQLite backup.

For local development, omit `HOST`, `PORT`, and `SECUREOPS_DB_PATH`; the API binds to `127.0.0.1:3001` and uses `./secureops.db`. You can set `PORT=3001` or a local database path explicitly when needed. Use `npm run dev:api` and `npm run dev` in separate terminals. The Vite proxy remains pointed at the local API unless `SECUREOPS_API_PROXY_TARGET` is set. The MCP STDIO workflow remains local: run `npm run dev:server` (or the existing MCP launch command) with a local environment as before; it does not use Railway or the hosted REST API.

Set `VITE_SECUREOPS_API_BASE_URL` to the API origin at dashboard build time and set `SECUREOPS_CORS_ORIGIN` to the exact dashboard origin on the API. The dashboard and API must be same-site (for example, `dashboard.example.com` and `api.example.com`); unrelated hosting domains are intentionally unsupported because cookies remain `SameSite=Strict`. Credentialed CORS is limited to that exact origin, and wildcard origins are rejected. Every state-changing API request must carry that exact `Origin`; authenticated mutations also require a session-bound `X-CSRF-Token`. Reviewer cookies are HTTP-only, secure in production, expire after eight hours, and are revoked in SQLite at logout.

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | Hosting platform | API listen port; defaults to `3001` locally |
| `HOST` | Hosted setup | Bind address; hosted setup should use `0.0.0.0`; local default is `127.0.0.1` |
| `SECUREOPS_DB_PATH` | Recommended | SQLite database file path; relative paths resolve from the process working directory |
| `SECUREOPS_AUTH_SECRET` | Yes | HMAC signing secret, minimum 32 characters |
| `SECUREOPS_REVIEWER_ID` | Yes | Login identity and audit actor |
| `SECUREOPS_REVIEWER_PASSWORD` | Yes in production | Server-side login password, at least 16 characters |
| `SECUREOPS_CORS_ORIGIN` | Yes in production | One exact same-site dashboard origin, including scheme and port; wildcard rejected |
| `VITE_SECUREOPS_API_BASE_URL` | Hosted dashboard | Public API origin compiled into dashboard; contains no secret |
| `SECUREOPS_API_PROXY_TARGET` | Optional, development only | Vite proxy API target |

Do not commit `.env` files or database files. `.env.example` contains placeholders only.

## Authentication limits

The hosted demo has one configured reviewer account. Protect it with a strong unique password and HTTPS. Login is protected by the browser's same-site cookie policy; a cross-origin deployment must use the same-site cookie context. This is not a multi-user identity provider, has no password rotation UI or rate limiting, and should be placed behind host-level abuse controls before public exposure.
