# Project memory

OpenMusabaqa — multi-tenant Quran competition platform. Next.js 16 App Router, React 19, TypeScript strict, Prisma 6 + PostgreSQL, Tailwind. Deployed on Vercel (Hobby) with Supabase (Free) for Postgres/Realtime.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next dev (webpack) on :3000 |
| `npm run build` | `prisma migrate deploy && next build --webpack` |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | `eslint .` (slow; lint specific files while iterating) |
| `npm test` | `node --test tests/*.test.mjs` (Node strips types from imported `.ts`) |
| `npm run db:seed` | superadmin / `SuperAdmin@123`, admin / `Admin@123` |

## Hard rules

- **No Prisma migrations on `feat/realtime-supabase`.** The realtime branch must not change the domain schema. Realtime policies live in `supabase/realtime-policies.sql` and are applied manually; never move them into `prisma/migrations`.
- **RLS is enabled only on `realtime.messages`.** Do not `alter table realtime.messages enable row level security` (already on; the statement fails). Do not add an insert policy: only the server publishes with the secret key. Domain tables stay Prisma-only behind `src/lib/access.ts` (ADR-001); deny-all domain RLS is optional manual hardening, not part of this branch.
- **Never put `SUPABASE_SECRET_KEY` or JWT signing material in `NEXT_PUBLIC_*`.**
- **`NEXT_PUBLIC_REALTIME_ENABLED` defaults to `false`.** Polling is the snapshot and fallback; merging must not change production behaviour with the flag off. It is build-time inlined, so toggling needs a redeploy.
- **Stage filtering is access-derived.** A code-only viewer always gets the filtered payload (no `judges`, `questions`, `participant.average`), even without `stage=1`. Never let a query parameter widen access.
- **Judge console uses the shared `staff` channel + `applyJudgeWorkspacePatch`.** It receives aggregate progress only; never broadcast per-judge points or trust the full payload to replace its group-filtered workspace.
- **Ordering uses the DB-derived `revision`** (`computeLiveRevision` from LiveState / active Participant / JudgeScore timestamps), never the payload build time. Clients ignore older snapshots/patches.
- **Publishing is best-effort via `after()`** and must never fail the mutation. Polling catches up.
- **Auth is the custom HMAC session cookie** (`src/lib/auth.ts`) plus the stage code cookie. No Supabase Auth. Realtime tokens are minted by `GET /api/realtime/token` after the normal guard.

## Realtime file map

| File | Role |
| --- | --- |
| `src/lib/realtime-token.ts` | Pure claims + HS256/ES256 signing; ES256 wins when JWK + kid are set |
| `src/app/api/realtime/token/route.ts` | Guarded 10-minute token minting |
| `src/lib/live.ts` | `statePayload`, `filterStagePayload`, `revision` |
| `src/lib/realtime-publish.ts` | REST publish to `:staff` and `:stage`, 1.5 s timeout |
| `src/lib/realtime-patch.ts` | Patch type + judge workspace reducer (pure) |
| `src/lib/live-revision.ts` | Pure revision computation/guards |
| `src/hooks/useRealtimeChannel.ts` | Private subscribe, token refresh, reconnect, fallback status |
| `src/components/RealtimeBadge.tsx` | Realtime / Connecting / Polling indicator |
| `supabase/realtime-policies.sql` | Manual RLS policies |
| `scripts/realtime-smoke.mjs` | Staging RLS/publish acceptance test |
| `docs/realtime-runbook.md` | Setup, apply, smoke, rollback, limits |

## Live surfaces

- `/live/[slug]` → `stage` topic; code holders filtered read-only, staff controls via POST.
- Admin Live tab (`src/app/admin/tabs/LiveTab.tsx`) → `staff` topic, applies the full payload.
- `/judge` (`src/app/judge/JudgeConsole.tsx`) → `staff` topic, applies the aggregate slice; 15 s safety poll.
- Public leaderboard stays HTTP (5 s).
- Poll interval: 15 s while `status === 'live'`, 3 s otherwise; `usePolling` pauses hidden tabs.

## Acceptance gate

Do not deploy/enable in production until: `supabase/realtime-policies.sql` applied, "Allow public access" off, env set, `npm test` green, `node scripts/realtime-smoke.mjs` green on staging, and the two-browser check passes. See `docs/realtime-runbook.md`.