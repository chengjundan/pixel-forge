# Pixel Forge Server Deployment Notes

## 1. Container build

Build from the monorepo root so the Dockerfile can access `packages/shared` and `apps/server`:

```bash
docker build -f apps/server/Dockerfile -t pixel-forge-server .
```

Run the container:

```bash
docker run --env-file apps/server/.env.production.example -p 3001:3001 pixel-forge-server
```

## 2. PostgreSQL production setup (Supabase / Neon)

Recommended environment variables:

- `DATABASE_URL=postgresql://...`
- `DB_SSL_ENABLED=true`
- `DB_POOL_MAX=20`
- `DB_POOL_IDLE_TIMEOUT_MS=30000`

### Notes

- Supabase and Neon both require SSL in most production setups.
- Keep `AUTO_MIGRATE=true` for initial rollout, then consider running `pnpm --filter @pixel-forge/server db:migrate` in CI/CD before app start.
- Use a separate production database user with least privilege.

### Backup strategy

- **Supabase**: enable point-in-time recovery / scheduled backups in the project console.
- **Neon**: enable branch restore / point-in-time restore and keep a nightly logical export.
- Recommended extra safeguard: run a nightly `pg_dump` to object storage (S3/R2) and retain at least 7-30 days.
- Before destructive schema changes, create an on-demand backup snapshot.

Example backup job:

```bash
pg_dump "$DATABASE_URL" --format=custom --file=backup-$(date +%F).dump
```

## 3. Redis cloud setup (Upstash)

Recommended environment variables:

- `REDIS_URL=rediss://default:password@host:6379`
- `REDIS_TLS_ENABLED=true`

### Notes

- Upstash commonly exposes `rediss://` URLs; the server also supports forcing TLS via `REDIS_TLS_ENABLED=true`.
- BullMQ and Redis Pub/Sub both reuse the same TLS-aware Redis config helper.
- Keep latency low by deploying the API in the same or nearby region.

## 4. Object storage

Production should use:

- `STORAGE_PROVIDER=s3`
- `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- Optional `S3_ENDPOINT` for S3-compatible providers like Cloudflare R2 / MinIO

## 5. OAuth configuration

Set these callback URLs to the public API domain:

- `GOOGLE_CALLBACK_URL=https://api.example.com/api/auth/google/callback`
- `GITHUB_CALLBACK_URL=https://api.example.com/api/auth/github/callback`
- `AUTH_SUCCESS_REDIRECT_URL=https://app.example.com/auth/callback`

## 6. Health checks

`GET /health` returns:

```json
{
  "status": "ok",
  "timestamp": "2026-03-30T00:00:00.000Z",
  "version": "0.1.0"
}
```

Use it for load balancer health probes and container `HEALTHCHECK`.
