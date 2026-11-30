# Architecture Decisions

## ADR-001 — Multi-tenancy by organization ownership, not row-level security

**Decision:** Every competition belongs to exactly one organization. Guards derive the organization from the session and match it to `competition.organizationId`. Superadmin bypasses scope only in explicit endpoints.

**Why:** The product is SaaS with simple tenant boundaries. Application-level guards are portable across databases and easy to audit in one file (`src/lib/access.ts`).

**Trade-off:** A missed guard is a cross-tenant leak. Every route follows the same pattern, and generic helpers always accept the competition/participant ID and resolve its owner before granting access. PostgreSQL RLS would add defense in depth but requires connection-level tenant context, which is awkward with pooled connections.

## ADR-002 — Zero-dependency authentication

**Decision:** Use Node crypto (`scrypt` + HMAC-SHA256) and a signed cookie instead of NextAuth, Auth.js, or JWT libraries.

**Why:** Next.js 16 / React 19 compatibility, no new dependencies, full control over revocation, and a small auditable surface.

**Trade-off:** We own password reset, email verification, and session storage concerns. Email flows are intentionally omitted; admins reset passwords manually. Sessions require a database read per request.

## ADR-003 — Session revocation via `sessionVersion`

**Decision:** Sessions embed the user's `sessionVersion`. Password changes, disabling a judge, and disabling an organization increment it, invalidating all existing cookies.

**Why:** Stateless cookies cannot be individually revoked without a store. A single integer delivers global revocation with one write.

**Trade-off:** Revocation is all-or-nothing per user. Per-device sessions would need a session table.

## ADR-004 — Independent per-judge scores with dynamic completion

**Decision:** `JudgeScore` is unique on `(participantId, judgeId)`. Completion compares submitted scores to the number of **active** assigned judges. No participant-level rollup row is stored.

**Why:** Judges submit independently and must never overwrite each other. Dynamic completion adapts when judges are added, disabled, or unassigned mid-competition. It also avoids stale denormalized averages.

**Trade-off:** Completion and averages are computed on read. With large datasets this can be optimized later with a materialized summary. Currently each request does a handful of indexed queries.

## ADR-005 — Polling instead of WebSockets/SSE

**Decision:** Client surfaces poll JSON endpoints at 3–5 second intervals.

**Why:** Works with serverless and multi-instance deployments without sticky sessions or a pub/sub layer. The database is the source of truth. Implementation is simple and resilient; failures leave existing data on screen.

**Trade-off:** Up to one interval of latency and constant read load. Load is modest, and polling can be replaced by SSE later because writes already return fresh state.

## ADR-006 — Public registration creates PENDING participants

**Decision:** Public submissions are not immediately eligible. They carry a registration code and require admin approval.

**Why:** Prevents spam and bad data from entering leaderboards, and gives organizers an explicit moderation step. Judges can still view non-rejected participants.

**Trade-off:** Manual approval work for organizers. Judges see pending participants and could score them before approval; the API allows scoring anything except `REJECTED`. Approval mainly gates public leaderboards.

## ADR-007 — Hidden points are omitted server-side

**Decision:** In `HIDDEN_POINTS` mode, `buildLeaderboard` sets `average` and `rank` to `null` and sorts by group/name.

**Why:** Hiding points in the UI alone leaks via API responses and ordering. Returning no values and no rank prevents inference.

**Trade-off:** Hidden leaderboards cannot reuse the ranking UI for silver/bronze badges. Participation status and submission counts remain visible by design.

## ADR-008 — FIXED and PERCENT scoring modes

**Decision:** Criteria are stored as JSON `[{ key, label, max, weight }]`. `FIXED` sums values bounded by `max`; `PERCENT` interprets values as 0–100 percentages multiplied by normalized weights.

**Why:** Organizations use either raw point tables or weighted-judging formats. Both can be represented without a separate criteria table.

**Trade-off:** `PERCENT` inputs are percentages per criterion, not points out of the criterion cap. The UI labels the mode to avoid confusion. Changing mode or criteria does not recalculate historical scores; stored `points` are authoritative.

## ADR-009 — Batches are implicit question groups

**Decision:** A batch is the set of `Question` rows sharing `(competitionId, groupId, number)`. There is no `Batch` table.

**Why:** Matches the existing competition domain (the organizer assigns a numbered set of ayah ranges) and avoids synchronization between a batch table and its questions.

**Trade-off:** Batches cannot carry metadata (label, difficulty summary) independently. Used state is duplicated per question row, though completion updates them together.

## ADR-010 — Legacy single-tenant code removed, not migrated

**Decision:** The previous `Group`/`Participant`/`Score`/`SystemState` single-tenant API and pages were replaced outright. No migration script was written.

**Why:** The legacy database was not reachable during implementation, and the new model has different ownership, scoring, and identifiers. A fresh `db push` is the intended upgrade path.

**Trade-off:** Existing deployments must export/reset data. The old services (`src/lib/store.ts`, `/api/state`, `/api/results`, `/api/events`, `/api/questions`, `/api/participants*`, `/api/judge/selections`) were deleted to avoid unauthenticated data access.

## ADR-011 — In-memory login rate limiting

**Decision:** Track failures in a process-local map (10 per 15 minutes per IP + username).

**Why:** No external dependency and adequate for a single instance. Successful logins clear failures, and errors are generic to avoid username enumeration.

**Trade-off:** Horizontally scaled instances multiply the effective limit; a restart clears counters. A shared store is the upgrade path.

## ADR-012 — Seed only platform identities

**Decision:** The seed creates exactly one superadmin and one admin attached to a demo organization. No demo competitions or judges.

**Why:** A predictable bootstrap for local development and first deployment without polluting real environments with sample competitions.

**Trade-off:** Developers must create their own competition/group/question/judge data during onboarding, which also exercises the admin flows.

## ADR-013 — The live stage is internal and staff-authenticated

**Decision:** `/live/[slug]` requires a staff session, uses `/api/live`, and all public live links, the public live API, and `Competition.publicLiveStage` were removed. Participants pick their number on the staff-operated venue screen.

**Why:** Batch claiming was unauthenticated and the stage is an operational surface, not public content. Keeping it staff-only prevents outsiders from claiming batches or watching internal state.

**Trade-off:** The venue device needs a signed-in staff session, and public visitors can no longer follow a live stage remotely. The leaderboard remains the public progress surface.

## ADR-014 — `isJudged` plus `reopenedAt` instead of a rollup

**Decision:** `Participant.isJudged` is the authoritative turn-closed flag. Reopening sets `isJudged = false`, clears the batch, and records `reopenedAt`. Scores older than `reopenedAt` are excluded from progress and the average but kept for history.

**Why:** Admins need to close stalled turns and make a participant selectable again without deleting score history or introducing a round table. `JudgeScore.updatedAt` is already maintained by Prisma, so attempt filtering needs no new score column.

**Trade-off:** Every read of scores must filter by the participant's `reopenedAt` in application code (Prisma cannot compare a parent column in a nested filter). The filters are centralized in `src/lib/scoring.ts`.

## ADR-015 — Admin scores are official but optional

**Decision:** Admins can submit scores through the same judge console. Their rows are included in the average but only `JUDGE`-role rows count toward automatic completion. Admins can always close a turn manually.

**Why:** Admins need to score as a fallback without making their own score mandatory or accidentally completing a turn while an assigned judge has not submitted.

**Trade-off:** Progress can show `1/3 judges` while an admin score exists. The UI labels the judge count explicitly.

## ADR-016 — Leaderboards are per group

**Decision:** The leaderboard API requires/selects one group at a time, ranks inside that group, and exposes a group list for tabs. There is no combined board. An `Unassigned` group appears only when needed.

**Why:** Combining groups mixes different categories and makes ranks meaningless. Per-group boards match how competitions award places.

**Trade-off:** Viewers must switch tabs to see other categories. The landing preview shows only the first populated group and labels it.

## ADR-017 — Paginated, searchable list APIs

**Decision:** Participants, judges, superadmin organizations, and users are paginated server-side with `q`/filters. Groups and questions are filtered client-side (small, grouped datasets). Shared parsing lives in `src/lib/list-query.ts`; shared controls are `ListToolbar` and `Pagination`.

**Why:** Unbounded lists do not scale and make navigation hard. Server-side pagination keeps payloads and rendering bounded.

**Trade-off:** Responses for these lists are envelopes (`{ items, total, page, pageSize, totalPages }`) instead of arrays, so every consumer must use `.items`. Search uses `contains`, which is not trigram-indexed; acceptable at expected competition sizes.

## ADR-018 — Cache the public landing and pause hidden polls

**Decision:** The landing page revalidates every 30 seconds instead of being fully dynamic. All polling surfaces use `usePolling`, which pauses when the document is hidden and never overlaps requests.

**Why:** Landing stats and previews are not personalized; querying them on every visit dominated read load. Idle dashboards and projector tabs should not poll invisibly.

**Trade-off:** Landing statistics can be up to 30 seconds stale, and a hidden tab resumes with one immediate refresh when it becomes visible.

## ADR-019 — Proposed: Cloudflare Durable Objects gateway for realtime

**Status:** Proposed, not implemented. ADR-005 polling remains current until rollout.

**Decision:** Replace 3–5 s polling on staff live surfaces with a Cloudflare Worker WebSocket gateway backed by one Durable Object per competition. Next.js keeps PostgreSQL as the source of truth, mints 60-second connection tickets, and publishes the already-computed `statePayload` after each committed mutation over an HMAC-signed endpoint. Public leaderboards stay HTTP and are edge-cached for ~3 seconds; polling remains as fallback and resync.

**Why:** Polling generates roughly 200 database queries per second at 100 live viewers and cannot deliver sub-second state. Durable Objects provide ordered per-room fan-out with hibernating sockets, so idle stages cost no duration and no reads. The hybrid keeps the existing Next.js/Prisma deployment and authentication model intact, unlike a full OpenNext migration.

**Trade-off:** A second deploy target, a new signed publish path, role-filtered payloads to protect judge data, and two code paths during the bake period. A single room is single-threaded, which is ample for staff screens but means anonymous crowds must use cached HTTP rather than sockets. Full design, protocol, testing, and cost model: [realtime-cloudflare.md](./realtime-cloudflare.md). If the deployment must stay on Vercel + Supabase, the alternative using Supabase Realtime Broadcast with private channels, custom JWT/RLS authorization, and server-side HTTP publishes is specified in [realtime-vercel-supabase.md](./realtime-vercel-supabase.md).

## ADR-020 — Supabase Realtime Broadcast with custom-JWT RLS

**Status:** Implemented 2026-11-28 behind `NEXT_PUBLIC_REALTIME_ENABLED` (default `false`). Polling remains the snapshot and fallback transport. Supersedes ADR-019 for the current Vercel + Supabase deployment; the Cloudflare design remains proposed.

**Decision:** Keep Next.js as the only writer and PostgreSQL as the source of truth. After a mutation commits, publish the already-computed live payload over HTTP to two private Supabase Realtime topics per competition: `:staff` (full payload) and `:stage` (filtered). Browsers subscribe directly to Supabase. Because the app keeps its own HMAC session cookie (ADR-002) and does not use Supabase Auth, `GET /api/realtime/token` mints a 10-minute Supabase-compatible JWT after the normal access guard, carrying `role=authenticated`, `app_role`, and `competition_id`. RLS on `realtime.messages` (the only surface a browser reaches directly) authorizes the topic from those claims. The judge console subscribes to the shared `staff` topic and applies only the active participant's aggregate slice; it never receives other judges' points. Payloads carry a database-derived `revision`, and the live stage is filtered by the resolved access path, not by a client query parameter.

**Why:** The live surfaces polled every 3 s, which produced roughly 200 database queries per second at 100 stage viewers. Broadcast moves reads to mutation time, avoids per-connection Vercel function time, and keeps the existing deployment. Private channels plus custom claims give realtime authorization without adopting Supabase Auth or duplicating domain RLS. The shared judge topic avoids per-judge channels and per-judge payload fan-out while still delivering sub-second progress.

**Trade-off:** Broadcast is at-most-once, so every client still loads an HTTP snapshot and keeps a 15 s safety poll; polling at 3 s resumes on failure. RLS decisions are cached until the token refreshes, so revocation lags by up to the 10-minute TTL (new tokens are blocked immediately by `sessionVersion`). The Free plan caps 200 concurrent connections and 100 messages/s, so a very large public stage audience degrades to polling. The Realtime policies are applied manually, not as a Prisma migration; domain tables intentionally keep no RLS because browsers never reach PostgREST and Prisma is the only client. Rollback is a flag change. Setup and acceptance: [realtime-runbook.md](./realtime-runbook.md).
