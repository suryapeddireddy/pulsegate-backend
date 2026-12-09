# Pulsegate backend

Express API wired to Neon Postgres, Managed Auth, AI Gateway, Functions, Realtime, and Upstash Redis.

## Requirements

- Node.js 20.19 or newer
- Neon project credentials in the ignored `.env` file
- Upstash Redis REST URL and token in the ignored `.env` file

The Neon CLI generates the service variables:

```powershell
neon deploy
```

Keep `.env` private. Use `.env.example` as the template for local development.

## Run

```powershell
npm install
npm run build
npm start
```

The server listens on `PORT` (3000 by default).

## Neon endpoints

- `GET /api/db/health` runs a query against Neon Postgres using `pg`.
- `GET /api/auth/health` checks Neon Auth's JWKS endpoint.
- `GET /api/me` verifies a Neon Auth bearer token before returning the user ID.
- `GET /api/ai/models` lists models available through the branch's AI Gateway.
- `POST /api/ai/chat` sends a validated chat-completions request; requires a valid bearer token.
- `GET /api/functions/hello` invokes the deployed `hello` Neon Function.
- `GET /api/realtime/health` subscribes to a live SQL query using Neon's Realtime SDK.

For browser sign-in, use `NEON_AUTH_BASE_URL` with `@neon/neon-js/auth` in the client and send its session token as `Authorization: Bearer <token>` to protected API routes. The auth, AI Gateway, and Realtime secrets must remain server-side.

AI Gateway model calls require prepaid credits on the Neon account. `/api/ai/models` is a no-inference check and does not incur model usage.

## Short links (Phase 1)

- `POST /api/v1/links` creates a short link. Send `originalUrl`, and optionally `customAlias` and an ISO `expiresAt`.
- `GET /:code` records a click and redirects to the original URL.
- `GET /api/v1/links/:code/stats` returns link metadata and the 20 most recent clicks.
- `PATCH /api/v1/links/:code/deactivate` deactivates the link.

The Prisma schema is in `prisma/schema.prisma`. With `DATABASE_URL` set in `.env`, sync and generate the client with:

```powershell
npx prisma@7 db push
npx prisma@7 generate
```
