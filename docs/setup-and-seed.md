# Setup and Seed

## Prerequisites

- Node.js 20+ (the project is developed on Node 24/26; Prisma 6 requires 18.18+)
- PostgreSQL 14+ (the schema uses a native string array)
- A database named `openmusabaqah` (or any name you put in `DATABASE_URL`)

## Environment variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled/runtime PostgreSQL connection |
| `DIRECT_URL` | Yes | Direct PostgreSQL connection used by Prisma CLI (`db push`, migrations, seed). Can equal `DATABASE_URL` locally. |
| `NEXT_PUBLIC_APP_URL` | Recommended | Base URL used when the admin UI renders public links |
| `AUTH_SECRET` | Yes in production | HMAC secret for session cookies, minimum 16 characters |
| `PG_DUMP_PATH` | No | Path to a `pg_dump` binary; defaults to `pg_dump` on `PATH`. Used by the superadmin SQL backup when available. |
| `PSQL_PATH` | No | Path to a `psql` binary; defaults to `psql` on `PATH`. Used to restore plain SQL backups when available. |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Next.js loads `.env`, then `.env.development`/`.env.production` with higher priority. If you keep a `.env.development` file, it must contain a non-empty `DATABASE_URL` and `DIRECT_URL`; an empty value overrides `.env` and Prisma will fail.

## Install

```bash
npm install
```

`postinstall` runs `prisma generate`. If the generated client is missing, run:

```bash
npx prisma generate
```

## Database setup

```bash
npm run db:push
```

`db push` synchronizes the schema without creating migration files. This is appropriate for the current development workflow. For production, create migrations instead:

```bash
npx prisma migrate dev --name init
```

## Seed

```bash
npm run db:seed
```

The seed (`prisma/seed.js`) is idempotent and creates:

| Role | Username | Password | Organization |
| --- | --- | --- | --- |
| `SUPERADMIN` | `superadmin` | `SuperAdmin@123` | none |
| `ADMIN` | `admin` | `Admin@123` | `OpenMusabaqa Demo` (`openmusabaqah-demo`) |

No judges, competitions, groups, questions, or participants are seeded.

The seed upserts by username and email. Re-running it resets both passwords to the values above and reactivates the accounts. Change the passwords after first sign-in.

## Run

```bash
npm run dev       # development (webpack)
npm run build     # production build
npm start         # production server
npm run typecheck # tsc --noEmit
npm run lint      # next lint
```

Default URL: `http://localhost:3000`.

## First-run checklist

1. Sign in at `/login` as `superadmin` and confirm the organization list.
2. Sign in as `admin`; create a competition in `/admin`.
3. Add at least one group and a question batch (for example batch 1 with two ayahs).
4. Create a judge from the **Judges** tab, copy the generated credentials, and confirm the assignment.
5. Optionally enable public registration in **Setup** and open `/register/[slug]`.
6. In the **Live stage** tab, activate an approved participant, then open `/live/[slug]` (staff sign-in required) and tap a batch number.
7. Sign in as the judge in a second browser/profile, open `/judge`, confirm the passage appears, and submit a score.
8. Watch `submittedCount` advance; the last judge marks the participant judged and the batch used. An admin can also close a stalled turn.
9. Open `/leaderboard/[slug]` and switch group tabs; ranks restart inside each group.

## Testing without email

With `EMAIL_PROVIDER="console"` (the default when no provider is configured), verification links are printed to the server console and echoed back in the response for development. Newsletter subscriptions are still saved; Brevo contact sync stays pending until `BREVO_API_KEY` and `BREVO_NEWSLETTER_LIST_ID` are set. See [BREVO_CONFIGURATION.md](./BREVO_CONFIGURATION.md) for provider setup.

## Existing single-tenant database

The previous version stored `Group`, `Participant`, `Question`, `Score`, and `SystemState` without organization or competition ownership. Running `db push` against that database fails with:

```
Added the required column `competitionId` ... without a default value
Added the required column `registrationCode` to `Participant` ...
```

Prisma cannot invent a competition owner for existing rows. Choose one of these paths:

1. **Fresh start (destructive):** back up the legacy data outside the app, then:
   ```bash
   npx prisma db push --force-reset
   npm run db:seed
   ```
   This drops all legacy tables and data.
2. **Preserve data:** export the legacy tables, reset the schema, create an organization and competition, then import participants/questions/groups with the new required fields (`competitionId`, `registrationCode`, status/source). Scores need a judge account and competition mapping.
3. **Custom SQL migration:** add nullable columns, create a legacy organization/competition, backfill, then enforce `NOT NULL` and create the new tables. This is the only path that keeps the legacy database intact in place.

Until the schema is applied, API routes that touch the database will fail, because new tables (`User`, `Competition`, etc.) and columns do not exist.

## Troubleshooting

### `Can't reach database server at localhost:5432`

- Start PostgreSQL and confirm the port/host in `DATABASE_URL`.
- If using Docker:

```bash
docker run --name openmusabaqah-db -e POSTGRES_PASSWORD=12345678 -e POSTGRES_DB=openmusabaqah -p 5432:5432 -d postgres:16
```

### `Environment variable not found: DIRECT_URL`

Add `DIRECT_URL` to `.env` (and to `.env.development` if it exists). Prisma validates datasource variables for CLI commands.

### `AUTH_SECRET must be set to at least 16 characters in production`

Set a 32+ character random secret in the production environment. The development fallback is not used when `NODE_ENV=production`.

### Sessions stop working after a restart

Sessions are signed with `AUTH_SECRET`. If the secret changes between deployments, all existing cookies become invalid. Keep it stable.

### Prisma client errors after schema changes

```bash
npx prisma generate
```

### Public registration returns `403` or `409`

- `403`: `publicRegistration` is disabled.
- `409`: `registrationOpen` is false, or the competition is `COMPLETED`/`ARCHIVED`.

### Public batch selection returns `409`

- No participant is active.
- The live state is not `waiting_batch` (a batch was already selected or judging started).
- The batch is already used.
- The competition is closed.

### Judge sees no competitions

Verify the judge has an **active** assignment for a non-archived competition and that the judge account is enabled.

## Importing local data to a cloud database

`npm run db:import-cloud` copies the local database (source) into a hosted PostgreSQL database (target).

### 1. Add the cloud credentials

Add the cloud connection string to `.env`. The file is git-ignored, so credentials are never committed:

```bash
# Cloud PostgreSQL used only by the import script.
TARGET_DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/openmusabaqa?schema=public&sslmode=require"

# Direct (non-pooled) connection, used to apply migrations on the target.
# On Supabase this is db.<project-ref>.supabase.co:5432, not the pooler host.
TARGET_DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/openmusabaqa?schema=public&sslmode=require"
```

- `TARGET_DATABASE_URL` can be your provider's pooled URL; `TARGET_DIRECT_URL` must be the direct connection.
- If `TARGET_DIRECT_URL` is omitted, the script uses `TARGET_DATABASE_URL` for migrations and warns when that host is a pooler.
- Keep `?sslmode=require` when the provider requires TLS.
- `SOURCE_DATABASE_URL` is optional; without it the script uses `DATABASE_URL`.
- You can pass both URLs on the command line instead, but they will be stored in your shell history.

### 2. Check the connection

```bash
npm run db:import-cloud -- --dry-run
```

A dry run never writes. If the target schema is empty it stops and tells you to run the import without `--dry-run`.

### 3. Import

```bash
# Append: existing target rows are kept and duplicate ids are skipped.
npm run db:import-cloud

# Exact clone: wipes the target tables first (destructive, must confirm).
npm run db:import-cloud -- --replace --yes
```

If the target has no schema yet, the script runs `prisma migrate deploy` against it first, then copies all application and CMS tables in dependency order and prints source/inserted/target row counts. If a table count differs, re-run with `--replace --yes` to force an exact copy.

## Deployment notes

- Set `AUTH_SECRET`, `DATABASE_URL`, `DIRECT_URL`, and `NEXT_PUBLIC_APP_URL` in the hosting provider.
- The build command runs `prisma migrate deploy && next build`, so each Vercel deployment applies pending migrations automatically. On Supabase, set `DIRECT_URL` to the direct connection (`db.<project-ref>.supabase.co:5432`); the pooler can reject migrations.
- Optionally run `db:seed` once, then remove it from the release flow.
- Use HTTPS; cookies become `secure` automatically in production.
- Polling endpoints are cheap but called frequently. If you scale horizontally, keep the database connection pool sized for the number of instances.
- The login rate limiter is per process. For strict limits, put a shared limiter in front (reverse proxy or Redis).
- `next-pwa` generates the service worker at build time. Verify `/manifest.json` and icons are reachable after deployment.
