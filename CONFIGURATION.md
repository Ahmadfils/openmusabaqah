# Configuration and Installation

This is the technical companion to the [README](README.md). It covers requirements, installation, settings, database setup, deployment, and troubleshooting.

## Contents

- [Requirements](#requirements)
- [Install](#install)
- [Settings](#settings)
- [Database and starter accounts](#database-and-starter-accounts)
- [Commands](#commands)
- [How the platform is put together](#how-the-platform-is-put-together)
- [Optional live updates](#optional-live-updates)
- [Mushaf reader](#mushaf-reader)
- [Email](#email)
- [Deployment](#deployment)
- [Security notes](#security-notes)
- [Troubleshooting](#troubleshooting)
- [Project layout](#project-layout)
- [Further reading](#further-reading)

## Requirements

| Tool | Version | Notes |
| --- | --- | --- |
| Node.js | 20 or newer | Prisma 6 requires 18.18+; Next.js 16 requires 20.9+. |
| PostgreSQL | 14 or newer | Local, Supabase, Neon, or any hosted provider. |
| npm | Included with Node.js | The repository ships a `package-lock.json`. |
| Email provider | Optional for local use | Brevo, Resend, or SMTP; the console fallback works out of the box. |

## Install

```bash
git clone https://github.com/Ahmadfils/openmusabaqah.git
cd openmusabaqah
npm install
```

`postinstall` runs `prisma generate`. Copy the example settings:

```bash
cp .env.example .env
```

Then edit `.env` using the reference below.

```mermaid
flowchart LR
    Clone["Clone the repository"] --> Install["npm install"]
    Install --> Env["Fill in .env"]
    Env --> Schema["Prepare the database"]
    Schema --> Seed["npm run db:seed"]
    Seed --> Dev["npm run dev"]
    Dev --> Done["Open http://localhost:3000"]
```

## Settings

Next.js loads `.env`, then `.env.development` or `.env.production` with higher priority. An empty value in an override file wins over `.env`, so keep `DATABASE_URL` and `DIRECT_URL` non-empty wherever they appear.

### Core

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled PostgreSQL connection used at runtime. |
| `DIRECT_URL` | Yes | Direct connection used by Prisma CLI commands. May equal `DATABASE_URL` locally. |
| `NEXT_PUBLIC_APP_URL` | Recommended | Absolute app URL used when the admin renders public links. |
| `NEXT_PUBLIC_SITE_URL` | Production | Canonical public origin for SEO metadata, canonical URLs, robots, and the sitemap. |
| `GOOGLE_SITE_VERIFICATION` | Optional | Search Console verification token. |
| `APP_URL` | Optional | Server-side URL used in emails and unsubscribe links. Falls back to `NEXT_PUBLIC_APP_URL`. |
| `AUTH_SECRET` | Yes in production | Signs session cookies. Minimum 16 characters; use 32+ random characters. |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### Email

| Variable | Purpose |
| --- | --- |
| `EMAIL_PROVIDER` | `resend`, `brevo`, `smtp`, or `console`. Unset auto-detects; `console` logs messages locally. |
| `EMAIL_FROM` | Default sender, for example `OpenMusabaqa <no-reply@openmusabaqa.org>`. |
| `BREVO_API_KEY` | Brevo API key for transactional email and newsletter contacts. |
| `BREVO_SENDER_EMAIL` | Brevo sender address; overrides `EMAIL_FROM` for Brevo. |
| `BREVO_SENDER_NAME` | Brevo sender display name. |
| `BREVO_NEWSLETTER_LIST_ID` | Numeric Brevo list ID. `BREVO_LIST_ID` is read as a fallback. |
| `RESEND_API_KEY` | Resend API key. |
| `SMTP_HOST` | SMTP server host. |
| `SMTP_PORT` | SMTP port, usually `587`. |
| `SMTP_SECURE` | `true` for implicit TLS, otherwise `false`. |
| `SMTP_USER` | SMTP username. |
| `SMTP_PASS` | SMTP password. |

See [docs/BREVO_CONFIGURATION.md](docs/BREVO_CONFIGURATION.md) for domain verification, SPF/DKIM/DMARC, and Vercel setup.

### Realtime (optional)

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key used by the browser to subscribe. |
| `SUPABASE_SECRET_KEY` | Server-only key used to publish. Never expose it to the browser. |
| `SUPABASE_JWT_PRIVATE_JWK` | JSON-encoded P-256 private JWK for ES256 signing. |
| `SUPABASE_JWT_KID` | Key ID matching the imported signing key. Required for ES256. |
| `SUPABASE_JWT_SECRET` | Legacy HS256 project secret, used only when no JWK is set. |
| `NEXT_PUBLIC_REALTIME_ENABLED` | Keep `false` until the live-update acceptance gate passes. Inlined at build time. |

> `NEXT_PUBLIC_*` values are embedded at build time. Changing them requires a redeploy.

## Database and starter accounts

Synchronize the schema, then seed:

```bash
npm run db:push
npm run db:seed
```

| Role | Username | Password | Organization |
| --- | --- | --- | --- |
| `SUPERADMIN` | `superadmin` | `SuperAdmin@123` | none |
| `ADMIN` | `admin` | `Admin@123` | OpenMusabaqa Demo (`openmusabaqah-demo`) |

The seed is idempotent and upserts by username and email. Re-running it resets both passwords and reactivates the accounts. Change the passwords after the first sign-in.

For production, prefer tracked migrations instead of `db push`:

```bash
npx prisma migrate dev --name init
```

`npm run build` already runs `prisma migrate deploy` before `next build --webpack`.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 3000 (webpack). |
| `npm run build` | Apply migrations and create a production build. |
| `npm start` | Serve the production build. |
| `npm run typecheck` | TypeScript check without emitting files. |
| `npm run lint` | ESLint across the repository. |
| `npm test` | Node test runner over `tests/*.test.mjs`. |
| `npm run db:generate` | Regenerate the Prisma client. |
| `npm run db:push` | Push the schema without migration files (development). |
| `npm run db:migrate` | Create and apply a development migration. |
| `npm run db:migrate:create` | Create a migration without applying it. |
| `npm run db:migrate:deploy` | Apply pending migrations (production). |
| `npm run db:migrate:status` | Show migration status. |
| `npm run db:seed` | Create or reset the starter accounts. |
| `npm run db:studio` | Open Prisma Studio. |
| `npm run brevo:sync-newsletter` | Sync pending newsletter contacts to Brevo. |

## How the platform is put together

```mermaid
flowchart TB
    subgraph Client["Browser or installed app"]
        Pages["Pages and screens"]
        Sync["Live updates<br/>polling plus optional realtime"]
    end

    subgraph Server["Application server"]
        Routes["Server routes"]
        Access["Session and access checks"]
        Publish["Change publisher"]
    end

    subgraph Services["Data and services"]
        Postgres[("PostgreSQL")]
        Mail["Email provider<br/>Brevo · Resend · SMTP"]
        Realtime["Supabase Realtime<br/>optional"]
    end

    Pages --> Routes
    Routes --> Access
    Access --> Postgres
    Routes --> Publish
    Routes --> Mail
    Publish -.-> Realtime
    Realtime -.-> Sync
    Sync --> Pages
```

| Layer | Technology |
| --- | --- |
| Framework | Next.js 16 App Router, React 19, TypeScript strict |
| Styling | Tailwind CSS with a custom gold and turquoise design system |
| Data | PostgreSQL with Prisma 6 |
| Live updates | Polling by default; optional Supabase Realtime broadcast |
| Email | Brevo, Resend, Nodemailer SMTP, or console |
| Quran text | Quran API |
| Delivery | Progressive Web App, installable and offline-capable |

## Optional live updates

Polling is the default and the fallback. Realtime broadcast channels are opt-in and must stay disabled until the acceptance gate passes:

1. Apply `supabase/realtime-policies.sql` manually.
2. Turn off "Allow public access" in Supabase.
3. Set the Supabase environment variables.
4. Run `npm test` and `node scripts/realtime-smoke.mjs` on staging; both must pass.
5. Complete the two-browser check.

Only then set `NEXT_PUBLIC_REALTIME_ENABLED="true"` and redeploy. Read [docs/realtime-runbook.md](docs/realtime-runbook.md) for setup, rollback, and limits.

Realtime rules for this repository:

- Never put `SUPABASE_SECRET_KEY` or JWT signing material in `NEXT_PUBLIC_*`.
- Do not enable RLS on domain tables; policies target `realtime.messages` only.
- Do not move realtime policies into `prisma/migrations`.
- Publishing is best-effort and must never fail the underlying mutation; polling catches up.

## Mushaf reader

The judge console can open the 604-page Madinah Mushaf. Pages are verified against committed checksums and cached in IndexedDB; a private Supabase Storage bucket mirrors them for faster, provider-independent reads. Full design, licensing, and runbook: [docs/mushaf-reader.md](docs/mushaf-reader.md).

| Variable | Default | Purpose |
| --- | --- | --- |
| `MUSHAF_ENABLED` | `true` | Hides the reader and returns 404 from `/api/mushaf/*` when `false` |
| `MUSHAF_STORAGE_BUCKET` | `mushaf` | Private bucket name |
| `MUSHAF_IMAGE_PRIMARY` | `jsdelivr` | Primary pinned image host |
| `MUSHAF_IMAGE_FALLBACK` | `raw-github` | Byte-identical fallback mirror |
| `MUSHAF_VERIFY_CHECKSUM` | `true` | Verify sha256 before serving or caching |
| `MUSHAF_ALLOW_REPAIR` | `false` | Allow overwriting a corrupt Storage object |

Storage uses the existing `NEXT_PUBLIC_SUPABASE_URL` and server-only `SUPABASE_SECRET_KEY`. The bucket is private and has **no `storage.objects` policies**; never expose the secret to the browser.

```bash
npm run mushaf:verify                 # manifest + anchors + checksums
npm run mushaf:storage-setup         # or apply supabase/mushaf-storage.sql
npm run mushaf:prewarm -- --from 1 --to 604
```

The edition and image commit are generated into `src/lib/mushaf/data/active.generated.ts`; changing them requires `npm run mushaf:manifest -- --edition <id>` and a redeploy. No Prisma migration is involved.

## Participant photos (optional)

Registrations and admin/judge participant forms accept an optional passport photo. Images are compressed in the browser (resized to at most 1024 px, JPEG) before upload, stored in Supabase Storage or Cloudflare R2, and served through `/api/participants/[id]/photo` (staff can always view/download; public leaderboard access follows the competition's "Show participant photos on leaderboards" setting).

If neither provider is configured, uploads are skipped silently and registrations still succeed. `PHOTO_STORAGE_PROVIDER` defaults to `auto`: Cloudflare R2 when complete, otherwise Supabase when its URL and secret key are present.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PHOTO_STORAGE_PROVIDER` | `auto` | `auto`, `supabase`, `cloudflare`, or `none` |
| `PARTICIPANT_PHOTOS_BUCKET` | `participant-photos` | Private Supabase Storage bucket |
| `CLOUDFLARE_R2_ACCOUNT_ID` | — | Cloudflare account id for R2 |
| `CLOUDFLARE_R2_ACCESS_KEY_ID` | — | R2 access key id (Object Read & Write) |
| `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | — | R2 secret access key (server only) |
| `CLOUDFLARE_R2_BUCKET` | `participant-photos` | R2 bucket name |

Supabase Storage reuses `NEXT_PUBLIC_SUPABASE_URL` and server-only `SUPABASE_SECRET_KEY`. Create the private bucket with `supabase/participant-photos-storage.sql`; no `storage.objects` policies are needed because only the server accesses it. During `npm run build`, `scripts/participant-photos-storage-setup.mjs` (also available as `npm run photos:storage-setup`) ensures the bucket exists automatically; it skips safely without blocking deploys when storage is unconfigured, set to `none`, or using Cloudflare R2 (create the R2 bucket manually).

## Email

- With `EMAIL_PROVIDER="console"`, verification links are printed to the server console and echoed in the response. Newsletter subscriptions are stored, but Brevo contact sync stays pending until `BREVO_API_KEY` and `BREVO_NEWSLETTER_LIST_ID` are set.
- Transactional messages use Brevo, Resend, or SMTP.
- Newsletter contacts are created or updated in Brevo on consent; unsubscribe state is stored in the database.

## Deployment

The project targets Vercel (Hobby) with PostgreSQL and Realtime on Supabase (Free).

1. Create the database and copy its pooled and direct connection strings into `DATABASE_URL` and `DIRECT_URL`.
2. Add every setting from the [Settings](#settings) section to the hosting provider.
3. Set `AUTH_SECRET` to a stable, long random value. Changing it invalidates all existing sessions.
4. Set `NEXT_PUBLIC_SITE_URL` to the production origin.
5. Deploy. The build applies migrations automatically.
6. After the first deploy, run the seed once against production if you need starter accounts, then change their passwords.

## Security notes

- Sessions use a signed HMAC cookie. There is no third-party auth provider.
- The stage code cookie and the staff session are checked on every protected route.
- Stage filtering is access-derived: a code-only viewer always receives the filtered payload, even without a stage query parameter. Never widen access through a query parameter.
- The judge console receives aggregate progress only; it never receives per-judge points.
- Domain tables are accessed through Prisma behind the access layer; RLS is enabled only on `realtime.messages`.
- Keep `AUTH_SECRET`, `SUPABASE_SECRET_KEY`, and JWT signing material server-side.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Can't reach database server at localhost:5432` | Start PostgreSQL and verify host, port, and credentials in `DATABASE_URL`. |
| `Environment variable not found: DIRECT_URL` | Add `DIRECT_URL` to `.env` and to `.env.development` if it exists. |
| `AUTH_SECRET must be set to at least 16 characters in production` | Set a 32+ character random secret in production. |
| Sessions stop working after a restart | Keep `AUTH_SECRET` stable across deployments. |
| Prisma client errors after schema changes | Run `npm run db:generate`. |
| Public registration returns `403` | `publicRegistration` is disabled. |
| Public registration returns `409` | Registration is closed, or the competition is completed or archived. |
| Public batch selection returns `409` | No participant is active. |
| Verification email never arrives | Use `EMAIL_PROVIDER="console"` locally, or configure a provider and check its logs. |

## Project layout

```
.
├── CONFIGURATION.md      # Installation and technical settings (this file)
├── LICENSE               # MIT license
├── README.md             # Plain-language overview
├── prisma/               # Schema, migrations, and seed script
├── public/               # Branding, icons, and static assets
├── scripts/              # Maintenance, import, and smoke-test scripts
├── src/
│   ├── app/
│   │   ├── admin/        # Organizer console and CMS
│   │   ├── api/          # Server routes
│   │   ├── judge/        # Judge scoring console
│   │   ├── live/         # Staff-only stage screen
│   │   └── results/      # Public competition directory and leaderboards
│   ├── components/       # Shared UI
│   ├── hooks/            # Polling and realtime hooks
│   └── lib/              # Access, sessions, live state, scoring, email
├── supabase/             # Manual realtime policies
└── tests/                # Node test suite
```

## Further reading

- [README](README.md)
- [Setup and seed](docs/setup-and-seed.md)
- [Architecture](docs/architecture.md)
- [Data model](docs/data-model.md)
- [API reference](docs/api-reference.md)
- [Auth and security](docs/auth-and-security.md)
- [Flows](docs/flows.md)
- [Realtime runbook](docs/realtime-runbook.md)
- [Email configuration](docs/BREVO_CONFIGURATION.md)
- [SEO](docs/seo.md)
