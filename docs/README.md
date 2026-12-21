# OpenMusabaqa Documentation

OpenMusabaqa is a multi-organization Quran competition platform. Organizations register, create competitions, invite judges, accept public registrations, run an internal live stage, and publish per-group leaderboards with configurable privacy.

## Roles

| Role | Entry point | Capabilities |
| --- | --- | --- |
| `SUPERADMIN` | `/superadmin` | Manage organizations, the platform user directory, and the landing CMS. |
| `ADMIN` | `/admin`, `/judge` | Manage competitions, groups, questions, participants, judges, criteria, visibility, the internal stage, and score from the shared judge console. Close stalled turns and reopen judged participants. |
| `JUDGE` | `/judge` | Score participants independently for assigned competitions, inspect the chosen passage, and manage participants/batches. |
| Public visitor | `/results`, `/leaderboard/[slug]`, `/register/[slug]` | Browse competitions, view per-group leaderboards, and register when enabled. The live stage is viewable read-only with the organizer's 6-character code. |

## Feature map

1. **Organization onboarding** — `/signup` creates an organization and its first admin in a single transaction and signs the admin in.
2. **Competition management** — admins create competitions, groups, question batches, scoring criteria, leaderboards, and judge accounts. Judges are attached per competition.
3. **Judge credentials** — admins can create judges with a custom or generated username/password, reset passwords (generated or chosen), and disable/enable access. Password changes and disabling increment `sessionVersion`, invalidating existing cookies.
4. **Public registration** — when enabled, `/register/[slug]` collects name, birthday (DD/MM/YYYY), one desired group selected through a searchable picker, an optional Level (surah), country first (searchable, required, default Burundi), city, optional phone formatted and validated for the selected country, and an optional passport photo. Registrations arrive as `PENDING` with a reference code; admins approve or reject.
5. **Independent judging** — each judge submits one score per participant. The turn completes when every active assigned judge has submitted. Admins can submit an official score that is included in the average but does not count toward completion. Judged participants can be reopened for a clean new attempt without deleting history.
6. **Participant and batch management** — admins and assigned judges can search/paginate participants, add/edit/delete them, assign groups/batches, activate the on-stage participant, and toggle the judged flag.
7. **Per-group leaderboards** — `PUBLIC`, `PRIVATE`, or `HIDDEN_POINTS`, with group tabs. Ranks restart inside each group; groups are never combined.
8. **Mushaf reader** — judges can open the assigned passage in the authentic 604-page Madinah Mushaf, jump by page/surah/juz/hizb, and read offline once pages are cached.
9. **Point ponderation** — `FIXED` mode sums criterion point caps; `PERCENT` mode weights criteria and normalizes the total to 100.
10. **Seed data** — `npm run db:seed` creates exactly one superadmin and one admin (with a demo organization), plus no judges or competitions.

## Documentation index

| Document | Contents |
| --- | --- |
| [architecture.md](./architecture.md) | System structure, request pipeline, tenant isolation, real-time strategy |
| [data-model.md](./data-model.md) | Prisma models, enums, relationships, invariants |
| [auth-and-security.md](./auth-and-security.md) | Password hashing, sessions, revocation, rate limiting, guards |
| [mdr.md](./mdr.md) | Minimum Data Requirements (MDR): field lengths, real-email rules, country-driven phone format, rate limits |
| [flows.md](./flows.md) | End-to-end product flows for every role |
| [api-reference.md](./api-reference.md) | Every HTTP endpoint, payload, and response |
| [setup-and-seed.md](./setup-and-seed.md) | Environment, database setup, seeding, scripts, troubleshooting |
| [BREVO_CONFIGURATION.md](./BREVO_CONFIGURATION.md) | Brevo API key, sender domain, SPF/DKIM/DMARC, newsletter list, unsubscribe |
| [decisions.md](./decisions.md) | Architectural decisions and trade-offs |
| [live-stage-upgrade.md](./live-stage-upgrade.md) | Internal stage, judged/reopen semantics, admin scoring, per-group boards, list APIs |
| [realtime-cloudflare.md](./realtime-cloudflare.md) | Proposed Cloudflare realtime gateway: Durable Objects architecture, protocol, security, phased implementation, testing, rollout and costs |
| [realtime-vercel-supabase.md](./realtime-vercel-supabase.md) | Implemented (flag-gated) Supabase Realtime design: Broadcast, custom JWT/RLS authorization, publish helper, client hook, limits and comparison with Durable Objects |
| [realtime-runbook.md](./realtime-runbook.md) | Realtime operations: Supabase signing-key import and rotation, P-256/ES256 troubleshooting, RLS policies, smoke test, rollback and limits |
| [mushaf-reader.md](./mushaf-reader.md) | 604-page Mushaf reader: image licensing, acquisition, Storage/IndexedDB caching, carousel UX, configuration, operations and tests |
| [seo.md](./seo.md) | Metadata, canonicals, Google Search Console and indexing checks |

## Quick start

```bash
npm install
cp .env.example .env        # fill DATABASE_URL, DIRECT_URL, AUTH_SECRET
npm run db:migrate:deploy   # apply migrations (or `npm run db:migrate` in development)
npm run db:seed
npm run dev
```

Seeded accounts:

| Role | Username | Password |
| --- | --- | --- |
| Superadmin | `superadmin` | `SuperAdmin@123` |
| Admin | `admin` | `Admin@123` |

Change both passwords after first sign-in.

## Tech stack

- Next.js 16 App Router, React 19, TypeScript strict
- PostgreSQL with Prisma 6
- Tailwind CSS 3 with the turquoise/gold design system
- `lucide-react` icons
- Quran content from `https://quranapi.pages.dev` (client-side: admin questions tab and judge passage view)

## Important constraints

- **Live surfaces use Supabase Realtime when enabled, with polling as the snapshot and fallback.** Set `NEXT_PUBLIC_REALTIME_ENABLED=true` only after applying `supabase/realtime-policies.sql` and passing the staging smoke test. The flag defaults to `false`, no Prisma migration is involved, and 3 s polling remains authoritative whenever the socket or token fails. See [realtime-runbook.md](./realtime-runbook.md).
- **Supabase RLS is enabled only on `realtime.messages`.** Browsers never reach PostgREST; domain tables stay Prisma-only behind `src/lib/access.ts`. Custom JWTs minted by the app authorize the private channels (ADR-020).
- **No external auth provider.** Sessions are HMAC-signed cookies backed by database checks; there are no new runtime dependencies for auth.
- **Email delivery** uses Brevo (transactional and newsletter), with Resend/SMTP alternatives and a console fallback for local development. See [BREVO_CONFIGURATION.md](./BREVO_CONFIGURATION.md).
- **Legacy databases need an explicit upgrade.** The old single-tenant tables contain data that cannot be backfilled automatically into the multi-tenant schema. See [Existing single-tenant database](./setup-and-seed.md#existing-single-tenant-database) before running `db push` against an existing installation.
