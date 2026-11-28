-- OpenMusabaqa — Supabase Realtime RLS policies
--
-- Apply this file manually with the Supabase SQL editor or `psql` against the
-- project's direct connection string.
-- It is intentionally NOT a Prisma migration: this branch must not alter the
-- domain schema. `prisma migrate deploy` will never run it.
--
-- Prerequisite: Supabase Dashboard → Realtime settings → disable
-- "Allow public access". Without it, private-channel authorization is not
-- enforced and these policies protect nothing.
--
-- Do NOT run `alter table realtime.messages enable row level security`.
-- Supabase already enables it and the statement fails (must be owner).
--
-- Authorization model: the app mints a short-lived JWT after its own session
-- or live-stage-code check (see src/app/api/realtime/token/route.ts). The JWT
-- carries role=authenticated plus app_role and competition_id claims. The
-- policies below compare those claims with the requested topic. Missing claims
-- collapse to '' and match no topic/role (fail closed).
--
-- Topics: competition:<competitionId>:staff and competition:<competitionId>:stage
-- Select is receive. There is deliberately no insert policy: only the server
-- publishes, with the secret key.

drop policy if exists "realtime staff read" on realtime.messages;
drop policy if exists "realtime stage read" on realtime.messages;

create policy "realtime staff read"
on realtime.messages
for select
to authenticated
using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) =
        'competition:'
        || coalesce(current_setting('request.jwt.claims', true)::json ->> 'competition_id', '')
        || ':staff'
    and coalesce(current_setting('request.jwt.claims', true)::json ->> 'app_role', '')
        in ('admin', 'judge', 'superadmin')
);

create policy "realtime stage read"
on realtime.messages
for select
to authenticated
using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) =
        'competition:'
        || coalesce(current_setting('request.jwt.claims', true)::json ->> 'competition_id', '')
        || ':stage'
    and coalesce(current_setting('request.jwt.claims', true)::json ->> 'app_role', '')
        in ('admin', 'judge', 'superadmin', 'stage')
);

-- Verify:
--   select polname, polcmd, polroles::regrole[], pg_get_expr(polqual, polrelid)
--   from pg_policy
--   where polrelid = 'realtime.messages'::regclass;
--
--   select relrowsecurity from pg_class where oid = 'realtime.messages'::regclass;
--
-- Expected: relrowsecurity = true, two SELECT policies, no INSERT policy.

-- ---------------------------------------------------------------------------
-- Optional hardening (NOT applied; domain tables are Prisma-only)
-- ---------------------------------------------------------------------------
-- Browsers never talk to PostgREST; every domain read/write goes through
-- Next.js + Prisma behind src/lib/access.ts. Enabling deny-all RLS on public
-- tables only helps if Prisma connects as a role that bypasses RLS (Supabase's
-- `postgres` role does; a least-privilege application role may not). Do not run
-- this without verifying the DATABASE_URL role first, and do not add it to a
-- Prisma migration on this branch.
--
-- begin;
--   alter table public."Competition" enable row level security;
--   alter table public."Participant" enable row level security;
--   alter table public."JudgeScore" enable row level security;
--   -- ... repeat for every table in the public schema. With no policies,
--   -- anon/authenticated lose access; Prisma (bypassrls) keeps working.
-- commit;