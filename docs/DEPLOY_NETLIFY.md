# Deploying TeckTrek'26 Results Portal on Netlify (Serverless)

This guide covers deploying the portal to **Netlify** using serverless Next.js Functions, external managed PostgreSQL, Redis, and S3-compatible object storage.

---

## 1. Prerequisites & Managed Services

Netlify serverless functions are stateless and ephemeral; you must provision external persistence services before deploying:

1. **Managed PostgreSQL 15/16** (e.g., Supabase or Neon in Mumbai `ap-south-1`):
   - Enable extensions `pgcrypto`, `pg_trgm`, and `citext` (applied by the initial migration).
   - Obtain both:
     - `DATABASE_URL`: Pooled connection string (PgBouncer / transaction pooler) for runtime queries.
     - `DIRECT_URL`: Direct non-pooled connection string for `prisma migrate deploy`.
2. **Managed Redis** (e.g., Upstash Redis in `ap-south-1`):
   - Required in production (`CACHE_DRIVER=redis`) for shared gate-decision caching, cache purge on emergency suspend, and distributed rate limiting.
3. **S3-Compatible Object Storage** (e.g., AWS S3 in `ap-south-1`, Cloudflare R2, or Supabase Storage S3):
   - Create two buckets:
     - **Private bucket** (`S3_PRIVATE_BUCKET`): Block all public access; holds pre-release participant/winner images accessed only via 5-minute presigned URLs.
     - **Public bucket** (`S3_PUBLIC_BUCKET`): CDN-fronted (or served via `S3_PUBLIC_CDN_URL`); holds promoted winner images after release.

---

## 2. Repository Build Configuration

The repository includes [netlify.toml](file:///c:/Users/HP/OneDrive/Desktop/Results/netlify.toml) and Prisma binary targets configured for Netlify:

- **`netlify.toml`**:
  - Build command: `npm run build` (executes `prisma generate && next build`).
  - Publish directory: `.next`.
  - Node version: `NODE_VERSION = "20"`.
- **Prisma Linux Lambda target**:
  - `prisma/schema.prisma` specifies `binaryTargets = ["native", "rhel-openssl-3.0.x"]` so Prisma Client bundles the query engine required by Netlify's serverless runtime.

---

## 3. Environment Variables in Netlify

In **Site configuration → Environment variables**, set every required variable documented in [.env.example](file:///c:/Users/HP/OneDrive/Desktop/Results/.env.example):

```env
NODE_ENV=production
APP_URL=https://your-site.netlify.app
NEXT_PUBLIC_RELEASE_STATUS_TRANSPORT=polling

DATABASE_URL=postgresql://... (pooled)
DIRECT_URL=postgresql://... (direct)

CACHE_DRIVER=redis
REDIS_URL=rediss://...

STORAGE_DRIVER=s3
S3_REGION=ap-south-1
S3_ENDPOINT=
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_PRIVATE_BUCKET=tecktrek-private
S3_PUBLIC_BUCKET=tecktrek-public
S3_PUBLIC_CDN_URL=https://cdn.example.com

SESSION_SECRET=<random >=32 char secret>
TOTP_ENCRYPTION_KEY=<64 hex chars / 32 bytes>
MEDIA_SIGNING_SECRET=<random >=32 char secret>
CSRF_SECRET=<random >=32 char secret>
```

> **Production Adapter Enforcement:** In production (`NODE_ENV=production`), the application explicitly rejects `CACHE_DRIVER=memory` and `STORAGE_DRIVER=local` at startup so stateless serverless invocations never rely on ephemeral memory or local disk.

---

## 4. Release Status Transport (Polling vs SSE)

Netlify serverless functions have bounded execution timeouts and are not designed for long-lived SSE streams across thousands of concurrent visitors.

- In production (`NODE_ENV=production` or `NEXT_PUBLIC_RELEASE_STATUS_TRANSPORT=polling`), `getReleaseStatusTransport()` forces **adaptive polling** against `GET /api/v1/release-status` (edge-cached `s-maxage=1`).
- Clients poll every `30 s` normally and every `5 s` during the final 2 minutes before `release_at` (with `±20%` jitter), keeping origin load flat during the `T0` spike.

---

## 5. Database Migration & Initial Seed

Run Prisma migrations from your CI/CD pipeline or a trusted workstation using the `DIRECT_URL` before opening public traffic:

```bash
npx prisma migrate deploy
```

For initial staging or event setup, seed the initial settings and Super Admin account (change default `SEED_*` passwords/TOTP secret first, or create production admins directly):

```bash
npx tsx prisma/seed.ts
```

---

## 6. Post-Deployment Verification

1. Connect the repository in Netlify and trigger a deploy (`npm run build` runs `prisma generate && next build`).
2. Verify `/` loads with HTTP 200 and no console errors.
3. Verify `NODE_ENV=production` uses Redis and S3 (no startup adapter errors in Netlify Function logs).
4. Verify `/api/v1/time` returns `Cache-Control: no-store` and accurate UTC `server_time_ms`.
5. Rotate any temporary seed credentials before scheduling official results.
