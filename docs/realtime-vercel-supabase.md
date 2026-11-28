# Realtime on Vercel + Supabase

Status: implemented behind `NEXT_PUBLIC_REALTIME_ENABLED` (default `false`) on 2026-11-28. Polling in [architecture.md](./architecture.md) remains the snapshot and fallback transport. Setup, acceptance, and rollback: [realtime-runbook.md](./realtime-runbook.md).

## 1. Summary

If the deployment stays on Vercel and Supabase, do **not** build a WebSocket server inside Next.js. Use **Supabase Realtime Broadcast** as the managed WebSocket fan-out layer:

- Next.js API routes stay the only writers. After a database mutation commits, they publish the already-computed live payload to a private channel over HTTP.
- Browsers subscribe directly to Supabase Realtime. Vercel functions are not held open per viewer.
- Private channels are authorized by RLS on `realtime.messages`. Because the app uses its own signed cookie (ADR-002), the token route mints a short-lived Supabase-compatible JWT with the user's role and competition scope.
- Polling stays as a fallback and as the initial snapshot source. Broadcast is best-effort and does not replay, so the client always fetches `GET /api/live` first and treats channel messages as patches.
- Public leaderboards stay HTTP and edge-cached. Only staff/stage sockets justify a persistent connection.

Vercel Functions also support native WebSockets (GA October 2026), but they are a poor fit for this workload: each connection is pinned to one instance, closes at the function duration limit, and has no cross-instance pub/sub. Replacing polling that way still requires Redis and a reconnect protocol. Supabase Realtime already provides that layer.

## 2. Baseline being replaced

| Surface | Current interval | Endpoint | Socket candidate |
| --- | --- | --- | --- |
| Internal live stage | 3 s | `GET /api/live?competitionId=...` | Yes (`:stage` topic) |
| Admin live tab | 3 s | `GET /api/live?competitionId=...` | Yes (`:staff` topic) |
| Judge console | 3 s | `GET /api/judge/workspace?competitionId=...` | Not in v1; per-judge payloads are a poor broadcast fit |
| Public leaderboard | 5 s | `GET /api/public/competitions/[slug]/leaderboard` | No; keep HTTP cache |
| Participant list | 5 s | `GET /api/admin/participants` | No; user-triggered refreshes are enough |

At 100 live viewers on `/live`, polling costs roughly 33 requests/s × 6 queries ≈ 200 database queries/s with 3 s staleness. With Broadcast, database reads occur on mutation, not on an interval.

## 3. Options considered

| Option | How it works | Verdict |
| --- | --- | --- |
| **Supabase Realtime Broadcast** | Clients subscribe to private channels; Next.js publishes via HTTP; RLS authorizes | **Recommended.** Managed fan-out, no per-connection function time, fits Vercel + Supabase. |
| Vercel Functions native WebSockets | `upgradeWebSocket()` holds a function invocation per connection | Not recommended. Pinned instances, duration cap, no cross-instance bus, needs Redis. |
| Supabase Postgres Changes | Realtime streams table changes from the WAL | Not recommended. RLS must be duplicated on domain tables, payloads are raw rows rather than computed live state, and write volume becomes read load. |
| Keep polling | Current design | Keep as fallback and for public pages. |

### 3.1 Why not Vercel native WebSockets

Vercel Functions now accept WebSocket upgrades from a route handler (`@vercel/functions` 3.10+, Fluid compute):

```ts
// app/api/ws/route.ts
import { upgradeWebSocket, type WebSocketData } from '@vercel/functions';

export async function GET() {
    return upgradeWebSocket((ws) => {
        ws.on('message', (data: WebSocketData) => ws.send(data));
    });
}
```

The constraints matter more than the API:

- **One instance per connection.** A connection is pinned to the function instance that accepted it. New connections are not guaranteed to land on the same instance, so broadcasting a mutation requires an external pub/sub store (for example Redis from the Vercel Marketplace) and a subscriber in every instance.
- **The connection ends at the function duration limit.** Hobby is capped at 300 s; Pro defaults to 300 s and can be raised to 800 s (1800 s in beta). A two-hour event therefore includes reconnects every 5–30 minutes, each needing auth and snapshot resync.
- **Billing while connected.** Functions are billed on active CPU plus provisioned memory time, and a socket keeps an invocation alive while idle. A managed Realtime service is a better fit for mostly-idle staff screens.
- **Resource limits.** File descriptors (1,024) are shared across concurrent executions, so socket count per instance is bounded well below that.

Use native WebSockets only if a custom binary protocol or an on-Vercel relay is a hard requirement. For this app it adds infrastructure without removing any of the hard parts.

## 4. Target architecture

```
 Browser (staff / stage)                  Vercel                         Supabase
 ───────────────────────                  ──────                         ────────
 GET /api/realtime/token ───────────────► token route
                                          ├─ getSession()
                                          ├─ hasCompetitionAccess()
                                          └─ sign 10-min JWT
 ◄──────────────────────────────────────── { token }

 subscribe (private) ───────────────────────────────────────────────────► Realtime
 competition:<id>:staff                                                  Broadcast
 competition:<id>:stage                                                  (WebSocket)

 GET /api/live ─────────────────────────► statePayload() ──► Prisma ──► Postgres
 ◄──────────────────────────────────────── snapshot

 staff action / judge score ────────────► POST /api/live
                                          POST /api/judge/score
                                          ├─ commit to Postgres
                                          └─ publishLive() ── HTTP ───► Realtime
                                                                          │
 ◄────────────────────────────────────── broadcast patch ────────────────┘
```

Responsibilities:

| Component | Responsibility |
| --- | --- |
| Next.js route handlers | Authorize, mutate Postgres, compute payload, publish after commit |
| `src/lib/realtime-publish.ts` | Server-only Supabase client; publish to staff and stage topics; never throws into the request path |
| `src/app/api/realtime/token/route.ts` | Mint a scoped 10-minute Supabase JWT after the normal access guard |
| Supabase Realtime | Fan-out, auth enforcement, presence, connection lifecycle |
| `src/hooks/useRealtimeChannel.ts` | Fetch token, subscribe, refresh token, expose `live`/`fallback` |
| `usePolling` | Initial snapshot, resync after reconnect, fallback when sockets fail |

The database remains the source of truth. Realtime is a transport for computed payloads, not a state store.

## 5. Authentication model

### 5.1 Why a custom JWT is required

Private Supabase channels require an authenticated JWT; Realtime applies RLS policies to `realtime.messages`. This app authenticates with its own HMAC-signed cookie and does not use Supabase Auth, so there is no Supabase user session to reuse.

The token route mints an HS256 JWT with:

| Claim | Value | Purpose |
| --- | --- | --- |
| `role` | `authenticated` | Postgres role used by Realtime RLS |
| `aud` | `authenticated` | Standard Supabase audience |
| `sub` | `user.id` | Stable subject; not used with `auth.uid()` in policies |
| `app_role` | `admin`, `judge`, `superadmin` | Custom claim checked by policies |
| `competition_id` | one competition ID | Binds the token to a single room |
| `iat`, `exp` | now, now + 600 s | Short lifetime limits policy-cache staleness |

Prerequisite: the Supabase project must accept these tokens. Use the project's legacy HS256 JWT secret if available. Projects that have migrated to asymmetric signing keys must either keep a compatible verification key or register the app's own signing key/JWKS. Verify a token against a staging project before building the rest.

`sub` intentionally carries the app's CUID, not a UUID. Policies read `request.jwt.claims` directly and do not call `auth.uid()`, which would cast to UUID and fail.

### 5.2 Token route

```ts
// src/app/api/realtime/token/route.ts
import crypto from 'node:crypto';
import { HttpError, handleRoute } from '@/lib/http';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { hasCompetitionAccess } from '@/lib/access';
import { hasLiveStageAccessCookie } from '@/lib/live-access';

const TTL_SECONDS = 600;

function encode(value: unknown) {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function sign(claims: Record<string, unknown>) {
    const secret = process.env.SUPABASE_JWT_SECRET;
    if (!secret) throw new HttpError(500, 'Realtime is not configured');

    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const body = encode(claims);
    const signature = crypto
        .createHmac('sha256', secret)
        .update(`${header}.${body}`)
        .digest('base64url');

    return `${header}.${body}.${signature}`;
}

export async function GET(request: Request) {
    return handleRoute(async () => {
        const url = new URL(request.url);
        const competitionId = url.searchParams.get('competitionId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');

        const surface = url.searchParams.get('surface') === 'stage' ? 'stage' : 'staff';
        const user = await getSession();

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                id: true,
                organizationId: true,
                publicLiveStage: true,
                liveStageCode: true,
                organization: { select: { isActive: true } },
            },
        });
        if (!competition || !competition.organization.isActive) {
            throw new HttpError(404, 'Competition not found');
        }

        const staffAccess = user ? await hasCompetitionAccess(user, competition) : false;
        const codeAccess =
            surface === 'stage' &&
            competition.publicLiveStage &&
            (await hasLiveStageAccessCookie(competition.id, competition.liveStageCode));

        if (!staffAccess && !codeAccess) {
            throw new HttpError(403, 'Stage access required');
        }

        // The venue screen gets a stage-only token even when opened by staff.
        const appRole = surface === 'stage' ? 'stage' : user!.role.toLowerCase();

        const now = Math.floor(Date.now() / 1000);
        const token = sign({
            sub: user?.id ?? `stage:${competition.id}`,
            role: 'authenticated',
            aud: 'authenticated',
            app_role: appRole,
            competition_id: competition.id,
            iat: now,
            exp: now + TTL_SECONDS,
        });

        return Response.json({ token, expiresIn: TTL_SECONDS });
    });
}
```

The route deliberately reuses `hasCompetitionAccess`; judges receive a token only while their `JudgeAssignment` is active, and admins only for their organization. A superadmin token is scoped to the one competition that was checked. Stage tokens are accepted from the same 6-character stage cookie that `GET /api/live` already trusts, but carry `app_role: "stage"`, so a projector device can never subscribe to the staff topic.

### 5.3 Client token refresh

Realtime caches authorization decisions for the life of a connection. When access changes, it is not re-evaluated until the client sends a new token or the old one expires. Ten-minute tokens plus a refresh at minute eight bound the window:

```ts
const { token, expiresIn } = await fetch(`/api/realtime/token?competitionId=${id}`, {
    credentials: 'same-origin',
}).then((res) => res.json());

await supabase.realtime.setAuth(token);
setTimeout(refreshToken, Math.max(60, expiresIn - 120) * 1000);
```

Removing a judge or disabling an account increments `sessionVersion`. Their next token request fails, their socket is dropped at token expiry, and their HTTP session is already invalid.

## 6. Channels, topics, and payloads

Two private topics per competition keep judge data away from the venue screen:

| Topic | Subscribers | Payload |
| --- | --- | --- |
| `competition:<id>:staff` | Admin live tab, judge console (when migrated) | Full `LiveStatePayload` |
| `competition:<id>:stage` | `/live/[slug]` venue screens | Same shape with `judges`, `questions`, and other staff-only fields removed |

Channel names are not secrets. RLS checks the JWT claims against the topic suffix, so guessing a topic is useless.

Broadcast messages are ephemeral and delivered at most once. Two rules follow:

1. **The client always loads an HTTP snapshot.** On mount and after every reconnect it calls `GET /api/live`; a channel message is a patch, never the first paint.
2. **Patches carry a version.** Publish the existing `updatedAt` (server time) and ignore messages older than the last applied snapshot. This makes duplicate or reordered deliveries harmless.

```ts
type LivePatch = {
    v: 1;
    competitionId: string;
    updatedAt: string;
    payload: LiveStatePayload; // role-filtered before publish
};
```

Do not publish `live.snapshot` on subscribe. Supabase Broadcast has no request/reply or snapshot-on-join; the HTTP fetch is simpler and already exists.

## 7. Row-level security

Create policies on `realtime.messages` for each topic. Select is receive; there is no insert policy for authenticated users because only the server publishes with a secret key.

```sql
-- Staff topic: admins, judges, and superadmins scoped to the token's competition.
create policy "realtime staff read"
on realtime.messages
for select
to authenticated
using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() =
        'competition:' || (current_setting('request.jwt.claims', true)::json ->> 'competition_id') || ':staff'
    and (current_setting('request.jwt.claims', true)::json ->> 'app_role')
        in ('admin', 'judge', 'superadmin')
);

-- Stage topic: staff and code-holding venue screens, filtered payload.
create policy "realtime stage read"
on realtime.messages
for select
to authenticated
using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() =
        'competition:' || (current_setting('request.jwt.claims', true)::json ->> 'competition_id') || ':stage'
    and (current_setting('request.jwt.claims', true)::json ->> 'app_role')
        in ('admin', 'judge', 'superadmin', 'stage')
);
```

Operational rules:

- In Supabase Dashboard → Realtime, disable **Allow public access**. Without this, private channel authorization is not enforced.
- Do **not** run `alter table realtime.messages enable row level security`. It is already managed by Supabase and the statement fails.
- Policies are cached per connection until a new JWT arrives or the token expires; keep tokens short.
- If presence is added, add matching `presence` select/insert policies for the same topics.

Apply the SQL through a dedicated migration. Prisma owns the domain schema, so keep these policies in a separate SQL file (for example `supabase/realtime-policies.sql`) applied by the Supabase CLI or dashboard, or in a Prisma migration that contains only raw `CREATE POLICY` statements. Test against staging before production.

## 8. Implementation

### 8.1 Environment and dependencies

```bash
npm install @supabase/supabase-js
```

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...          # server only, never NEXT_PUBLIC
SUPABASE_JWT_SECRET=...                    # signs realtime tokens
NEXT_PUBLIC_REALTIME_ENABLED=false
```

Use the publishable/secret key pair; the legacy `anon`/`service_role` keys are being retired. The secret key bypasses RLS and must never reach the browser.

### 8.2 Publish helper

Move `statePayload()` from `src/app/api/live/route.ts` into `src/lib/live.ts` and export its inferred type, so both the GET route and the publish helper share the exact shape:

```ts
// src/lib/live.ts
export async function statePayload(competitionId: string) {
    /* moved unchanged from src/app/api/live/route.ts */
}
export type LiveStatePayload = Awaited<ReturnType<typeof statePayload>>;
```

```ts
// src/lib/realtime-publish.ts
import type { LiveStatePayload } from '@/lib/live';

async function broadcast(topic: string, event: string, payload: unknown) {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!base || !key) return;

    const encodedTopic = encodeURIComponent(topic).replace(/%3A/gi, ':');
    const url =
        `${base}/realtime/v1/api/broadcast/` +
        `${encodedTopic}/events/${encodeURIComponent(event)}?private=true`;

    const res = await fetch(url, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(1500),
    });

    if (!res.ok) throw new Error(`broadcast ${topic} failed: ${res.status}`);
}

export async function publishLive(competitionId: string, payload: LiveStatePayload) {
    if (process.env.NEXT_PUBLIC_REALTIME_ENABLED !== 'true') return;

    const patch = { v: 1, competitionId, updatedAt: payload.updatedAt, payload };
    const stage = {
        ...patch,
        payload: {
            ...payload,
            judges: undefined,
            questions: undefined,
        },
    };

    const results = await Promise.allSettled([
        broadcast(`competition:${competitionId}:staff`, 'live.patch', patch),
        broadcast(`competition:${competitionId}:stage`, 'live.patch', stage),
    ]);

    for (const result of results) {
        if (result.status === 'rejected') {
            console.warn('[realtime] publish failed', result.reason);
        }
    }
}
```

The REST endpoint is used directly so the server does not need a Supabase client, a connection, or a subscription. `?private=true` is required; without it the REST broadcast is public. `channel.httpSend()` (supabase-js ≥ 2.76.0) is an equivalent alternative that also uses HTTP and requires no subscription, but the raw endpoint is explicit about privacy. Publishing must happen after the transaction commits; calling it inside a Prisma transaction risks a message for a rollback.

Broadcasting from a Postgres trigger with `realtime.send()` is possible, but it would duplicate `statePayload` in SQL and couple payload shape to migrations. Keep payload construction in TypeScript; the trigger path is better suited to simple table-change notifications.

Wire it at the end of the mutation handlers:

```ts
// src/app/api/live/route.ts (POST, after the action commits)
await publishLive(competitionId, await statePayload(competitionId));

// src/app/api/judge/score/route.ts (after the score upsert / live transition)
await publishLive(competitionId, await statePayload(competitionId));
```

Keep `publishLive` non-throwing and time-bounded. A failed publish must not fail the scoring request; polling and the next mutation catch up.

### 8.3 Client hook

```ts
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);

type Status = 'idle' | 'connecting' | 'live' | 'fallback';

export function useRealtimeChannel(
    competitionId: string,
    surface: 'staff' | 'stage',
    onPatch: (patch: any) => void,
) {
    const [status, setStatus] = useState<Status>('idle');
    const onPatchRef = useRef(onPatch);
    onPatchRef.current = onPatch;

    useEffect(() => {
        if (process.env.NEXT_PUBLIC_REALTIME_ENABLED !== 'true') {
            setStatus('fallback');
            return;
        }

        let cancelled = false;
        let channel: ReturnType<typeof supabase.channel> | null = null;
        let refreshTimer: ReturnType<typeof setTimeout> | null = null;
        let attempts = 0;

        const topic = `competition:${competitionId}:${surface}`;

        async function connect() {
            setStatus('connecting');
            try {
                const res = await fetch(
                    `/api/realtime/token?competitionId=${encodeURIComponent(competitionId)}&surface=${surface}`,
                    { credentials: 'same-origin' },
                );
                if (!res.ok) throw new Error('token request failed');
                const { token, expiresIn } = await res.json();
                if (cancelled) return;

                await supabase.realtime.setAuth(token);
                if (cancelled) return;

                channel = supabase
                    .channel(topic, { config: { private: true } })
                    .on('broadcast', { event: 'live.patch' }, ({ payload }) => {
                        onPatchRef.current(payload);
                    })
                    .subscribe((state) => {
                        if (state === 'SUBSCRIBED') {
                            attempts = 0;
                            setStatus('live');
                        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
                            attempts += 1;
                            setStatus(attempts > 2 ? 'fallback' : 'connecting');
                        }
                    });

                refreshTimer = setTimeout(async () => {
                    if (cancelled) return;
                    const next = await fetch(
                        `/api/realtime/token?competitionId=${encodeURIComponent(competitionId)}&surface=${surface}`,
                        { credentials: 'same-origin' },
                    ).then((r) => (r.ok ? r.json() : null));
                    if (next?.token) await supabase.realtime.setAuth(next.token);
                    refreshTimer = null;
                }, Math.max(60, (expiresIn ?? 600) - 120) * 1000);
            } catch {
                if (!cancelled) setStatus('fallback');
            }
        }

        void connect();

        return () => {
            cancelled = true;
            if (refreshTimer) clearTimeout(refreshTimer);
            if (channel) void supabase.removeChannel(channel);
        };
    }, [competitionId, surface]);

    return { status };
}
```

`usePolling` remains in charge of data:

```ts
const load = useCallback(async () => { /* existing GET + setState */ }, [competitionId]);
const { status } = useRealtimeChannel(competitionId, 'stage', (patch) => {
    if (patch.updatedAt >= lastUpdatedAt.current) {
        lastUpdatedAt.current = patch.updatedAt;
        setLive(patch.payload);
    }
});

usePolling(load, status === 'fallback' || status === 'idle' ? 3_000 : 15_000, {
    immediate: true,
});
```

The slow 15 s poll while the socket is healthy is a safety net, not the primary transport. It also resyncs after a missed patch. On `visibilitychange`, fetch once so a sleeping PWA catches up.

### 8.4 Surfaces

| Surface | Change |
| --- | --- |
| Admin live tab | Subscribe `staff`; apply patches; slow poll to 15 s |
| `/live/[slug]` stage | Subscribe `stage`; apply patches; slow poll to 15 s |
| Judge console | Leave at 3 s polling in v1. A shared judge topic would either leak other judges' scores or require one topic per judge. Revisit only if per-user channels are worth the extra publishes. |
| Public leaderboard | No change; keep HTTP with `s-maxage`/SWR caching |

### 8.5 Presence (optional)

Presence shows who is actually connected, which is different from `judgeCount` (active assignments). It uses the same topic but separate `presence` policies:

```ts
channel.on('presence', { event: 'sync' }, () => {
    setOnline(Object.keys(channel.presenceState()).length);
});
await channel.track({ role: 'judge', joinedAt: new Date().toISOString() });
```

Do not replace `judgeCount` with presence: a judge who did not open the console still counts toward completion.

## 9. Limits and cost

Supabase Realtime quotas (per project):

| Plan | Concurrent connections | Messages/s | Payload |
| --- | --- | --- | --- |
| Free | 200 | 100 | 256 KB |
| Pro | 500 | 500 | 3,000 KB |
| Pro (no spend cap) / Team | 10,000 | 2,500 | 3,000 KB |

Additional limits: 100 channels per connection, 72-hour replay retention for database-sent messages, and automatic disconnect when the message rate is exceeded (`tenant_events`).

For this workload, staff and stage sockets are typically under 50; Free limits are technically enough, but production should use Pro for reliability and support. No per-connection function duration is billed, unlike Vercel native WebSockets. Public audience traffic never touches Realtime; it stays on cached HTTP.

Broadcast Replay is not used here: it applies to private channels with database-sent messages, has a 25-message/request limit, and requires connected clients to create daily partitions. HTTP snapshot plus slow polling is simpler.

## 10. Security checklist

- [ ] Private channels enabled; **Allow public access** off.
- [ ] `SUPABASE_SECRET_KEY` and `SUPABASE_JWT_SECRET` exist only in server env, never in `NEXT_PUBLIC_*`.
- [ ] Token route runs the same `getSession` + `hasCompetitionAccess` guard as the HTTP APIs.
- [ ] Code-holding venue screens get only a stage-scoped token, never a staff token.
- [ ] Policies check `competition_id` and `app_role`; one competition cannot read another's topic.
- [ ] Stage payload is filtered before publish; judge points and question answer sets are not sent to the venue topic.
- [ ] No insert policy for authenticated users; only the server publishes.
- [ ] Token TTL ≤ 15 minutes and refresh occurs before expiry.
- [ ] Publish helper is non-throwing and time-bounded (1.5 s).
- [ ] RLS matrix tests cover anonymous, judge, admin, superadmin, wrong competition, and expired token.

## 11. Testing

| Test | Expected |
| --- | --- |
| Anonymous subscribe to a private topic | Rejected; no messages |
| Judge A subscribes to competition A `staff` | Receives patches |
| Judge A subscribes to competition B `staff` | Rejected |
| Stage token (staff or 6-character code) subscribes to `staff` | Rejected (stage payload only) |
| Stage token issued without a valid code and without a session | 403 from the token route |
| Staff token subscribes to `stage` | Receives filtered payload |
| Expired token | Connection rejected; refresh reconnects |
| Disable Realtime in the project | Hook flips to `fallback`; 3 s polling continues |
| Score submitted by one judge | Other admin tab updates within target latency without HTTP poll |
| Two rapid actions | Last `updatedAt` wins; no rollback to older state |
| Publish failure (bad secret) | Request still succeeds; warning logged; polling catches up |

Local testing can use the Supabase CLI stack (`supabase start`) with the policies applied. Load-test with 50 simulated subscribers for the duration of an event; watch the project's Realtime connection and message-rate metrics. Target: p95 patch delivery ≤ 500 ms when Vercel functions and the Supabase project are in the same region.

## 12. Rollout and operations

1. Apply RLS policies to staging; test the matrix.
2. Deploy token and publish routes with `NEXT_PUBLIC_REALTIME_ENABLED=false`.
3. Wire the admin live tab; enable for internal users only.
4. Wire `/live`; keep the 3 s fallback.
5. Enable production, monitor publish failures and `CHANNEL_ERROR` rate for one event.
6. Roll back by setting the flag to `false` and redeploying; polling is untouched and immediately authoritative.

Operational signals: publish success rate, publish latency, token request rate/401s, Realtime concurrent connections, message rate, channel error rate, fallback rate, and p95 time from mutation commit to client patch.

Secret rotation: rotate the server secret key in Supabase and Vercel together; rotate the JWT secret only outside events, because it invalidates every live token at once. Clients recover through their refresh timer or a reconnect.

## 13. Risks

| Risk | Mitigation |
| --- | --- |
| Broadcast is at-most-once | HTTP snapshot on mount/reconnect, slow poll, `updatedAt` guard |
| No server ordering guarantee | Full payload per patch; ignore older versions; resync |
| Policy cache survives revocation | 10-minute tokens; refresh re-applies claims; `sessionVersion` blocks renewal |
| JWT secret migration to asymmetric keys | Verify signing in staging first; support legacy secret or custom JWKS |
| Peak connection quota | Staff-only sockets; leaderboard stays HTTP; upgrade plan if needed |
| Message-rate quota | One publish per mutation (two topics); coalesce rapid updates if needed |
| Regional latency | Co-locate Vercel function region and Supabase project; target same-region p95 |
| Secret key exposure | Server-only env; rotate immediately; RLS still blocks anonymous reads of private topics |
| Vendor coupling | Payload/protocol is transport-agnostic; the Cloudflare DO gateway can replace the transport later |
| Stage data leak | Separate topic and server-side payload filter; test with a stage token |

## 14. Comparison with the Cloudflare design

| Dimension | Supabase Realtime | Cloudflare Durable Objects |
| --- | --- | --- |
| Hosting change | None; stays on Vercel + Supabase | Adds a Worker deployment and secrets |
| Fan-out | Managed | One DO per competition |
| Auth | Supabase JWT + RLS policies | Signed 60 s tickets |
| State | Ephemeral broadcast; Postgres remains authoritative | DO stores last snapshot, `seq`, resync |
| Delivery | At most once, no replay (HTTP resync) | Ordered per room, monotonic `seq`, snapshot on connect |
| Scale | 500 (Pro) / 10,000 (no cap) connections | 1,000 req/s soft per room; staff sockets are few |
| Latency | Regional Supabase endpoint | Cloudflare edge |
| Ops burden | Low: policies, token route, publish helper | Medium: Worker, DO class, HMAC publishes, runbook |
| Cost | Included in Supabase plan | Workers Paid minimum plus usage |
| Best fit | Staying on Vercel + Supabase | Global edge latency or an authoritative room |

Recommendation: use Supabase Realtime while the deployment stays on Vercel + Supabase. Move to Durable Objects only if sub-second ordered delivery or edge proximity becomes a measured requirement; the client protocol (`patch` + `updatedAt` + HTTP snapshot) survives the switch.

## 15. File map

New:

- `supabase/realtime-policies.sql` — RLS policies for `realtime.messages`
- `src/app/api/realtime/token/route.ts` — scoped JWT minting
- `src/lib/realtime-publish.ts` — server-only HTTP publish
- `src/hooks/useRealtimeChannel.ts` — subscribe, refresh, fallback status

Modified:

- `src/app/api/live/route.ts` — publish after each committed action
- `src/app/api/judge/score/route.ts` — publish after the score/transition
- `src/app/admin/tabs/LiveTab.tsx` — apply patches, slow polling while live
- `src/app/live/[slug]/LiveStage.tsx` — subscribe to `:stage`, apply patches
- `.env.example` — Supabase URL/keys, JWT secret, feature flag
- `package.json` — `@supabase/supabase-js`
- `docs/README.md`, `docs/architecture.md`, `docs/realtime-cloudflare.md` — cross-links

## 16. References

- [Vercel Functions: WebSockets](https://vercel.com/docs/functions/websockets)
- [Vercel Functions limits](https://vercel.com/docs/functions/limitations)
- [Supabase Realtime Broadcast](https://supabase.com/docs/guides/realtime/broadcast)
- [Supabase Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization)
- [Supabase Realtime limits](https://supabase.com/docs/guides/realtime/limits)
- [Supabase JWT signing keys](https://supabase.com/docs/guides/auth/signing-keys)

## 17. Implementation notes (2026-11-28)

The branch implements the design with these deliberate changes:

- **Signing is env-selected.** ES256 with an app-owned P-256 JWK (`SUPABASE_JWT_PRIVATE_JWK` + `SUPABASE_JWT_KID`) takes precedence; HS256 with `SUPABASE_JWT_SECRET` is the fallback. Set exactly one method per project. See the runbook for the key import/rotation steps.
- **Stage filtering is access-derived, not query-derived.** A caller with only the stage code always receives the filtered payload, even without `stage=1`. `GET /api/live?stage=1` additionally gives staff the lean stage shape.
- **Revision, not build time.** Every payload/patch carries `revision = max(LiveState.updatedAt, active Participant.updatedAt/judgedAt/reopenedAt, active JudgeScore.updatedAt)`. Clients ignore older snapshots and patches, which makes slow snapshots and out-of-order delivery harmless.
- **Judge console uses the shared `staff` topic.** It applies only the active participant's aggregate slice with `applyJudgeWorkspacePatch` (never per-judge points), keeps its group-filtered workspace, and reconciles with a 15 s poll. No per-judge topics or personalized broadcasts.
- **Publish timing uses `after()`.** `/api/live` reuses the payload it returns; `/api/judge/score` computes the payload after the response. Publishes are non-throwing and time-bounded. If `after()` proves unreliable on a deployment, awaiting the publish is the fallback.
- **Extra publish sites:** reopening/closing a participant from the admin participant list, and judge assignment changes (`judgeCount`). Other participant and judge edits are bounded by the 15 s poll.
- **No Prisma migration.** `supabase/realtime-policies.sql` is applied manually and must not live under `prisma/migrations`. Domain-table RLS is documented as optional hardening only.
- **Testing:** `npm test` covers signing, revision ordering, and the judge reducer. `scripts/realtime-smoke.mjs` is the staging acceptance test for the RLS matrix; the real Supabase project is required.