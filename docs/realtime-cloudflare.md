# Cloudflare Realtime Gateway — Design & Implementation

**Status:** Proposed. Polling is still the implemented strategy (ADR-005, ADR-018). This document records the analysis, the target architecture, the protocol, and the phased implementation plan for replacing polling with a Cloudflare WebSocket gateway built on Durable Objects.

**Audience:** maintainers implementing or reviewing the realtime layer.

**Related docs:** [architecture.md](./architecture.md), [decisions.md](./decisions.md), [auth-and-security.md](./auth-and-security.md), [live-stage-upgrade.md](./live-stage-upgrade.md), [api-reference.md](./api-reference.md).

---

## 1. Summary

Keep PostgreSQL as the source of truth and keep the Next.js app on its current host. Add a small Cloudflare Worker that terminates WebSockets at the edge and routes them to one Durable Object per competition. Next.js mints short-lived connection tickets and publishes state after each committed mutation; the Durable Object keeps the hot snapshot, fans it out to connected staff screens, and hibernates between events.

The public leaderboard stays an HTTP endpoint with edge caching. It does not need per-viewer sockets.

Expected outcomes:

| Metric | Today (polling) | After |
| --- | --- | --- |
| Update latency | 0–3 s (avg ~1.5 s) | p95 ≤ 500 ms, p99 ≤ 1 s |
| Live-path DB reads at 100 viewers | ~200 queries/s | near zero between mutations |
| Network cost per idle screen | 20 requests/min | 0 messages (protocol pings handled by runtime) |
| Idle compute cost | serverless function invocations | Durable Object hibernates, no duration billing |

---

## 2. Discovery — what the code does today

Inspected on 2026-11-28.

| Surface | File | Interval | Endpoint |
| --- | --- | --- | --- |
| Internal live stage | `src/app/live/[slug]/LiveStage.tsx` | 3 s | `GET /api/live?competitionId=...` |
| Judge console | `src/app/judge/JudgeConsole.tsx` | 3 s | `GET /api/judge/workspace?competitionId=...` |
| Admin live tab | `src/app/admin/tabs/LiveTab.tsx` | 3 s | `GET /api/live?competitionId=...` |
| Public leaderboard | `src/app/leaderboard/[slug]/page.tsx` | 5 s | `GET /api/public/competitions/[slug]/leaderboard` |
| Admin participants | `src/app/admin/tabs/ParticipantsTab.tsx` | 5 s | participants list API |

`usePolling` (`src/hooks/usePolling.ts`) is well behaved: no overlapping requests, pauses while hidden, resumes immediately on visibility. The problem is not correctness but load and latency.

`GET /api/live` alone performs roughly six queries per request: `LiveState`, active judge count, judge assignments, participant with scores, available batches, and batch questions. A 100-viewer stage therefore produces about 33 requests/s and ~200 queries/s returning mostly identical data.

Write routes already return the fresh state payload:

- `POST /api/live` returns `statePayload(competitionId)` for `activate`, `select_batch`, `assign_batch`, `close`, `reset`.
- `POST /api/judge/score` recomputes the summary and returns it.
- Admin participant edits (judged flag, group/batch changes) change leaderboard and workspace data.

This is why the realtime layer can be added without changing the data model: the server already has the payload that clients need next.

Constraints discovered:

- Authentication is a signed `om_session` cookie handled by `src/lib/auth.ts`; guards live in `src/lib/access.ts` and `src/lib/live-access.ts`.
- The live stage is staff-authenticated (ADR-013), although `/api/live` still honors `publicLiveStage` + `liveStageCode` for read-only stage devices.
- Leaderboards have `PUBLIC`, `PRIVATE`, and `HIDDEN_POINTS` visibility; only anonymous `PUBLIC` responses are cacheable.
- The app is a PWA (`next-pwa`); mobile browsers will suspend sockets when backgrounded, so reconnect-on-focus and resync are mandatory.
- Deployment currently relies on serverless instances without sticky sessions (ADR-005), which is exactly why a shared stateful hub is needed.

---

## 3. Goals and non-goals

### Goals

1. Sub-second propagation of live-stage, judging, and admin state.
2. Remove steady-state database reads caused by polling.
3. Work with the current Next.js/Postgres deployment; no rewrite of write APIs.
4. Degrade gracefully to polling when WebSockets are unavailable.
5. Keep the hot path cheap when nothing is happening (hibernation).
6. Never leak judge identities, live codes, or private scores to stage screens.

### Non-goals (v1)

- Moving the Next.js app to Cloudflare Workers (see §14).
- Audio/video streaming (Cloudflare Realtime/WebRTC, Stream) — separate concern.
- Replacing Postgres or introducing an event-sourced write model.
- Real-time public leaderboards for anonymous crowds; cached HTTP is deliberate.
- Offline conflict resolution; Postgres remains authoritative and the client resyncs.

---

## 4. Decision log

| ID | Decision | Why | Trade-off |
| --- | --- | --- | --- |
| RT-1 | Hybrid: Next.js stays on its host; Cloudflare Worker + DO handles realtime | Fastest path, no Prisma/OpenNext migration, keeps existing auth and DB | One more deploy target and a signed publish hop |
| RT-2 | One Durable Object per competition (`idFromName(competitionId)`) | Natural isolation, scales horizontally, one ordered event stream per room | A single room is single-threaded (soft ~1,000 req/s) — far above need |
| RT-3 | WebSocket Hibernation API | Connections survive without billing idle duration; protocol pings do not wake the object | Must avoid `setInterval`/long timers; state after wake comes from storage/attachments |
| RT-4 | v1 broadcasts full `statePayload`, not field-level deltas | The server already computes this payload; simpler and self-healing | Larger frames (~2–10 KB); optimize to deltas later with `seq` gap detection |
| RT-5 | Public leaderboard remains HTTP, edge-cached 3 s | Audience can be large; sub-second ranking is not required; cache absorbs spikes | Up to ~3 s stale for anonymous viewers |
| RT-6 | 60-second HS256 connection tickets minted by Next | Reuses session/stage-code checks; Worker never parses app cookies | Reconnect requires a ticket round-trip; clock skew must be tolerated |
| RT-7 | HMAC-signed publish endpoint from Next server | DO is not publicly reachable; publish calls are authenticated and replay-limited | Shared secret rotation and ±5 min clock window |
| RT-8 | Polling remains as fallback and resync source | Networks block WS, mobile suspends sockets, publish can fail | Two code paths to maintain during the bake period |
| RT-9 | Role-scoped fan-out using WebSocket tags | Stage screens must not receive judge identities or notes | Payload filtering needs tests to prevent regressions |
| RT-10 | Deploy realtime separately from the Next app | Independent scaling and rollout; protocol versioned | Two deploy pipelines; keep protocol backward compatible |

---

## 5. Target architecture

```
Judge / Admin / Stage browser
        │  wss://rt.openmusabaqa.org/ws?competition=<id>&ticket=<60s HS256>
        ▼
Cloudflare edge (nearest POP: TLS, WAF, rate limiting)
        ▼
Worker gateway (workers/realtime/src/index.ts)
   • validates Origin and ticket (HMAC-SHA256)
   • routes to the room; reject invalid upgrades before waking a DO
        ▼
CompetitionRoom — Durable Object, one per competition
   • hibernating WebSockets, tagged by role
   • snapshot { seq, updatedAt, payload } in SQLite-backed storage
   • broadcasts role-filtered `statePayload`
        ▲
        │ POST /internal/publish?competition=<id>
        │ X-Realtime-Signature: t=<unix>,v1=<hmac>
Next.js API routes ──► PostgreSQL (source of truth)
        │
Public leaderboard ──► GET (HTTP) ──► edge cache 3 s / SWR 30 s
```

Component responsibilities:

| Component | Owns | Does not own |
| --- | --- | --- |
| PostgreSQL + Prisma | Truth for participants, scores, live state, visibility | Fan-out or presence |
| Next.js API routes | Validation, authorization, transactions, payload construction | Holding open connections |
| Worker gateway | Upgrade validation, ticket verification, publish authentication, routing | Business rules, DB access |
| CompetitionRoom DO | Ordered `seq`, hot snapshot, role-filtered fan-out, presence | Persistence of record, scoring rules |
| Browser | Rendering, reconnect/backoff, `seq` ordering, resync | Authority over state |

---

## 6. Data and protocol

### 6.1 Room snapshot

Stored in DO storage under `snapshot` (SQLite-backed class, so values up to 8 MB; keep the actual payload well under 100 KB).

```ts
// Mirrors the shape returned by statePayload() in src/app/api/live/route.ts
export type LiveStatePayload = {
    competitionId: string;
    state: {
        competitionId: string;
        currentGroupId: string | null;
        currentParticipantId: string | null;
        currentBatchNumber: number | null;
        status: string; // inactive | waiting_batch | judging | completed
        updatedAt: string;
    };
    judgeCount: number;
    judges?: { id: string; username: string; displayName: string | null }[];
    participant: {
        id: string;
        name: string;
        identifier: string | null;
        status: string;
        groupId: string | null;
        batchNumber: number | null;
        group: { name: string } | null;
        isJudged: boolean;
        submittedCount: number;
        complete: boolean;
        average: number | null;
    } | null;
    batches: { batchNumber: number; isUsed: boolean }[];
    questions: unknown[];
    updatedAt: string;
};

type RoomSnapshot = {
    seq: number;
    updatedAt: string;
    payload: LiveStatePayload;
};
```

Role filtering happens in the room, never in the client:

- `admin`: full payload (judges list, questions).
- `judge`: full payload minus other judges' personal notes (the payload contains no notes) — allowed.
- `stage`: `{ competitionId, state, judgeCount, participant, batches, updatedAt }`; no `judges`, no `questions`, no live code, no private scores.

### 6.2 Connection

The browser first calls `GET /api/realtime/ticket?competitionId=...`. The response is:

```json
{
  "url": "wss://rt.openmusabaqa.org",
  "ticket": "<header>.<payload>.<signature>",
  "expiresIn": 60
}
```

Ticket claims (HS256, signed with `REALTIME_TICKET_SECRET`):

```json
{ "c": "<competitionId>", "r": "admin", "sub": "<userId>", "iss": "openmusabaqa", "v": 1, "iat": 1795770000, "exp": 1795770060 }
```

The Worker verifies signature, `iss`, `v`, `exp`, and `c` against the `competition` query parameter. The Durable Object re-verifies and derives `role`/`sub` from the verified claims, never from client-supplied query parameters. Tickets authorize connection only; a connected socket may outlive the ticket.

Allowed roles: `admin` (owner admin/superadmin), `judge` (active assignment), `stage` (verified stage-code device, read-only).

### 6.3 Message envelope

All server messages are JSON strings:

```json
{ "v": 1, "seq": 42, "type": "live.patch", "data": { ...LiveStatePayload } }
```

| Type | Direction | Meaning |
| --- | --- | --- |
| `live.snapshot` | server → client | Initial or requested full snapshot |
| `live.patch` | server → client | New committed state; `seq` increases by 1 |
| `live.empty` | server → client | Room has no state yet (`seq: 0`) |
| `room.error` | server → client | Recoverable error before close |
| `resync` | client → server | Request a snapshot (gap detected or after wake) |

Client rules:

- Ignore any message with `seq <= lastSeq`.
- `live.patch` is a full payload in v1, so a gap is self-healing; still send `resync` when `seq` jumps by more than 1 to confirm.
- Close codes: `1000` normal, `1008` policy, `1009` too large, `4001` unauthorized, `4002` ticket expired. On `4001`/`4002`, refetch a ticket before reconnecting.
- Do not send app-level pings; the runtime answers protocol pings without waking the object. Application messages are restricted to `resync` and rate-limited.

### 6.4 Storage layout inside the DO

| Key | Value | Notes |
| --- | --- | --- |
| `snapshot` | `RoomSnapshot` | Overwritten on each publish; one row read per connect/resync |
| `seq` | number | Optional; can be derived from `snapshot.seq` |
| `seen:<eventId>` | timestamp | Optional Phase-5 idempotency set, pruned by alarm |

WebSocket attachments hold only `{ role, sub, joinedAt }` (≤16 KB limit).

---

## 7. Security model

### 7.1 Ticket issuance

`src/app/api/realtime/ticket/route.ts` mirrors the access checks of `GET /api/live`:

1. Load competition with organization active flag.
2. If a session exists and `hasCompetitionAccess(user, competition)` → role `admin` for `ADMIN`/`SUPERADMIN`, `judge` for assigned `JUDGE`.
3. Otherwise, if `publicLiveStage` and `hasLiveStageAccessCookie(...)` → role `stage`.
4. Otherwise `403`.

Add a per-IP/route rate limit (reuse the pattern in `src/lib/live-code-rate-limit.ts`) so ticket minting cannot be used as an oracle.

### 7.2 Publish authentication

Only the Next server may publish:

```
POST https://rt.openmusabaqa.org/internal/publish?competition=<id>
X-Realtime-Signature: t=<unix-seconds>,v1=<hex HMAC-SHA256(secret, "<t>.<rawBody>")>
```

Worker checks:

- Timestamp within ±300 s.
- HMAC matches in constant time.
- `body.competitionId` equals the query parameter.
- Body size ≤ 256 KB.

The DO stub is only reachable through the Worker binding, so the DO trusts requests that reach `/publish`. No CORS, no public origin route.

### 7.3 Other controls

- **Origin allowlist** on upgrade (`ALLOWED_ORIGINS`), rejecting mismatched browser origins.
- **Cloudflare rate limiting** on `/ws` upgrades per IP; WAF managed rules on the realtime hostname.
- **Per-socket message limit** in the DO (max 512 bytes, 10 messages/min, `resync` only).
- **Payload filtering** by role before send; unit-tested.
- **No secrets in client**: tickets only; publish secret and ticket secret are Worker secrets and server-side envs.
- **Secret rotation**: accept `REALTIME_TICKET_SECRET_PREVIOUS` and `REALTIME_PUBLISH_SECRET_PREVIOUS` for a 24-hour overlap window.

---

## 8. Implementation plan

### Phase 0 — Preparation

1. Move `openmusabaqa.org` (or a subdomain zone) onto Cloudflare DNS so the Worker can own `rt.openmusabaqa.org`.
2. Create a Cloudflare API token (Workers Scripts: Edit, DNS: Edit) and store it in CI.
3. Add env vars to `.env.example` and deployment settings:

```env
# Public WebSocket origin used by the browser
NEXT_PUBLIC_REALTIME_URL="wss://rt.openmusabaqa.org"
# Server-to-Worker publish origin
REALTIME_INTERNAL_URL="https://rt.openmusabaqa.org"
# Shared with the Worker secrets of the same names
REALTIME_TICKET_SECRET="<48-byte random>"
REALTIME_PUBLISH_SECRET="<48-byte random>"
# Kill switch; when false the app uses the existing 3–5 s polling
NEXT_PUBLIC_REALTIME_ENABLED="false"
```

Local development uses `ws://127.0.0.1:8787` and `http://127.0.0.1:8787`.

### Phase 1 — Worker + Durable Object

New package `workers/realtime` (independent from the Next build).

`workers/realtime/wrangler.toml`:

```toml
name = "openmusabaqa-realtime"
main = "src/index.ts"
compatibility_date = "2026-11-01"
workers_dev = false

[[routes]]
pattern = "rt.openmusabaqa.org"
custom_domain = true

[[durable_objects.bindings]]
name = "ROOMS"
class_name = "CompetitionRoom"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["CompetitionRoom"]

[vars]
ALLOWED_ORIGINS = "https://openmusabaqa.org,https://www.openmusabaqa.org,http://localhost:3000"
```

Secrets:

```bash
cd workers/realtime
npx wrangler secret put REALTIME_TICKET_SECRET
npx wrangler secret put REALTIME_PUBLISH_SECRET
npx wrangler deploy
```

`workers/realtime/src/index.ts` — gateway responsibilities:

```ts
import { CompetitionRoom } from './competition-room';
import { verifyPublishSignature } from './signature';
import { verifyTicket } from './ticket';

export { CompetitionRoom };

export interface Env {
    ROOMS: DurableObjectNamespace<CompetitionRoom>;
    REALTIME_TICKET_SECRET: string;
    REALTIME_PUBLISH_SECRET: string;
    ALLOWED_ORIGINS: string;
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/health') {
            return Response.json({ ok: true });
        }

        if (url.pathname === '/ws') {
            if (request.headers.get('Upgrade') !== 'websocket') {
                return new Response('Expected WebSocket upgrade', { status: 426 });
            }

            const origin = request.headers.get('Origin') ?? '';
            const allowed = env.ALLOWED_ORIGINS.split(',').map((value) => value.trim());
            if (origin && !allowed.includes(origin)) {
                return new Response('Forbidden origin', { status: 403 });
            }

            const ticket = url.searchParams.get('ticket') ?? '';
            const claims = await verifyTicket(ticket, env.REALTIME_TICKET_SECRET);
            const competitionId = url.searchParams.get('competition') ?? '';
            if (!claims) return new Response('Invalid ticket', { status: 401 });
            if (claims.c !== competitionId) {
                return new Response('Ticket does not match competition', { status: 403 });
            }

            const room = env.ROOMS.get(env.ROOMS.idFromName(competitionId));
            return room.fetch(request);
        }

        if (url.pathname === '/internal/publish' && request.method === 'POST') {
            const competitionId = url.searchParams.get('competition') ?? '';
            const rawBody = await verifyPublishSignature(request, env.REALTIME_PUBLISH_SECRET);
            if (!rawBody) return new Response('Invalid signature', { status: 401 });

            const body = JSON.parse(rawBody) as { payload?: { competitionId?: string } };
            if (!body.payload || body.payload.competitionId !== competitionId) {
                return new Response('Competition mismatch', { status: 400 });
            }

            const room = env.ROOMS.get(env.ROOMS.idFromName(competitionId));
            return room.fetch(
                new Request(`https://room/publish?competition=${encodeURIComponent(competitionId)}`, {
                    method: 'POST',
                    body: rawBody,
                    headers: { 'Content-Type': 'application/json' },
                }),
            );
        }

        return new Response('Not found', { status: 404 });
    },
} satisfies ExportedHandler<Env>;
```

`workers/realtime/src/competition-room.ts` — hibernating room:

```ts
import { DurableObject } from 'cloudflare:workers';
import { verifyTicket } from './ticket';
import type { Env } from './index';

type Role = 'admin' | 'judge' | 'stage';
type Snapshot = { seq: number; updatedAt: string; payload: Record<string, unknown> };

function filterForRole(payload: Record<string, unknown>, role: Role) {
    if (role !== 'stage') return payload;
    const { judges: _judges, questions: _questions, ...safe } = payload;
    return safe;
}

export class CompetitionRoom extends DurableObject<Env> {
    private async snapshot(): Promise<Snapshot | null> {
        return (await this.ctx.storage.get<Snapshot>('snapshot')) ?? null;
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === '/publish') return this.publish(request);
        if (url.pathname === '/ws') return this.connect(request);
        return new Response('Not found', { status: 404 });
    }

    private async connect(request: Request): Promise<Response> {
        const url = new URL(request.url);
        const claims = await verifyTicket(
            url.searchParams.get('ticket') ?? '',
            this.env.REALTIME_TICKET_SECRET,
        );
        if (!claims) return new Response('Unauthorized', { status: 401 });

        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        // Tags let us broadcast to a subset with getWebSockets('judge').
        this.ctx.acceptWebSocket(server, [claims.r]);
        server.serializeAttachment({ role: claims.r, sub: claims.sub ?? null, joinedAt: Date.now() });

        const snapshot = await this.snapshot();
        if (snapshot) {
            server.send(JSON.stringify({
                v: 1,
                seq: snapshot.seq,
                type: 'live.snapshot',
                data: filterForRole(snapshot.payload, claims.r),
            }));
        } else {
            server.send(JSON.stringify({ v: 1, seq: 0, type: 'live.empty' }));
        }

        return new Response(null, { status: 101, webSocket: client });
    }

    private async publish(request: Request): Promise<Response> {
        const body = (await request.json()) as { payload: Record<string, unknown> };
        const previous = await this.snapshot();
        const next: Snapshot = {
            seq: (previous?.seq ?? 0) + 1,
            updatedAt: new Date().toISOString(),
            payload: body.payload,
        };

        // One storage write per committed mutation. No timers, so the object can hibernate.
        await this.ctx.storage.put('snapshot', next);
        this.broadcast(next);
        return Response.json({ seq: next.seq });
    }

    private broadcast(snapshot: Snapshot): void {
        for (const ws of this.ctx.getWebSockets()) {
            const { role } = ws.deserializeAttachment() as { role: Role };
            try {
                ws.send(JSON.stringify({
                    v: 1,
                    seq: snapshot.seq,
                    type: 'live.patch',
                    data: filterForRole(snapshot.payload, role),
                }));
            } catch {
                // Socket closed between iterations; close handler will clean up.
            }
        }
    }

    async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
        if (typeof message !== 'string' || message.length > 512) {
            ws.close(1009, 'Message too large');
            return;
        }
        let parsed: { type?: string };
        try {
            parsed = JSON.parse(message) as { type?: string };
        } catch {
            ws.close(1008, 'Invalid JSON');
            return;
        }
        if (parsed.type !== 'resync') {
            ws.close(1008, 'Unsupported message');
            return;
        }
        const snapshot = await this.snapshot();
        const { role } = ws.deserializeAttachment() as { role: Role };
        ws.send(JSON.stringify({
            v: 1,
            seq: snapshot?.seq ?? 0,
            type: 'live.snapshot',
            data: snapshot ? filterForRole(snapshot.payload, role) : null,
        }));
    }

    async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
        if (code >= 1000 && code < 5000 && ![1004, 1005, 1006, 1015].includes(code)) {
            ws.close(code, reason);
        } else {
            ws.close();
        }
    }
}
```

Hibernation rules for this class:

- Never call `setInterval` or keep long `setTimeout`s; they prevent eviction and create duration charges.
- Do all per-connection state in `serializeAttachment`, not instance fields.
- The constructor is re-run after wake — keep it free of I/O.
- Protocol ping/pong is automatic and free; do not implement application heartbeats.
- Batch multiple logical updates into one frame in Phase 5 if score bursts become visible; each message costs a context switch.

`workers/realtime/src/ticket.ts` — WebCrypto verification (HS256). Decode base64url, verify HMAC, then validate `iss`, `v`, `exp`, and required claims. Use `crypto.subtle.verify` with an imported HMAC key; never use non-constant-time string comparison. `workers/realtime/src/signature.ts` does the equivalent for the publish header and returns the raw body only when the signature is valid.

### Phase 2 — Next.js ticket + publish helpers

`src/lib/realtime-ticket.ts` (server-only, no new dependencies — mirrors ADR-002):

```ts
import 'server-only';
import crypto from 'node:crypto';

export type RealtimeRole = 'admin' | 'judge' | 'stage';

export function signRealtimeTicket(
    claims: { c: string; r: RealtimeRole; sub?: string },
    secret: string,
    ttlSeconds = 60,
): string {
    const encode = (value: object) =>
        Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const payload = encode({
        ...claims,
        iss: 'openmusabaqa',
        v: 1,
        iat: now,
        exp: now + ttlSeconds,
    });
    const signature = crypto
        .createHmac('sha256', secret)
        .update(`${header}.${payload}`)
        .digest('base64url');
    return `${header}.${payload}.${signature}`;
}
```

`src/app/api/realtime/ticket/route.ts`:

```ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { handleRoute, HttpError } from '@/lib/http';
import { getSession } from '@/lib/auth';
import { hasCompetitionAccess } from '@/lib/access';
import { hasLiveStageAccessCookie } from '@/lib/live-access';
import { signRealtimeTicket, type RealtimeRole } from '@/lib/realtime-ticket';

export async function GET(request: Request) {
    return handleRoute(async () => {
        const competitionId = new URL(request.url).searchParams.get('competitionId');
        if (!competitionId) throw new HttpError(400, 'competitionId is required');

        const competition = await prisma.competition.findUnique({
            where: { id: competitionId },
            select: {
                id: true,
                organizationId: true,
                organization: { select: { isActive: true } },
                publicLiveStage: true,
                liveStageCode: true,
            },
        });
        if (!competition?.organization.isActive) throw new HttpError(404, 'Competition not found');

        const user = await getSession();
        let role: RealtimeRole | null = null;
        let sub: string | undefined;

        if (user && (await hasCompetitionAccess(user, competition))) {
            role = user.role === 'JUDGE' ? 'judge' : 'admin';
            sub = user.id;
        } else if (
            competition.publicLiveStage &&
            (await hasLiveStageAccessCookie(competition.id, competition.liveStageCode))
        ) {
            role = 'stage';
        }

        if (!role) throw new HttpError(403, 'Stage access required');

        const secret = process.env.REALTIME_TICKET_SECRET;
        if (!secret) throw new HttpError(503, 'Realtime is not configured');

        return NextResponse.json({
            url: process.env.NEXT_PUBLIC_REALTIME_URL,
            ticket: signRealtimeTicket({ c: competition.id, r: role, sub }, secret),
            expiresIn: 60,
        });
    });
}
```

`src/lib/realtime-publish.ts` (server-only, never throws):

```ts
import 'server-only';
import crypto from 'node:crypto';

export async function publishLiveState(competitionId: string, payload: unknown): Promise<void> {
    const base = process.env.REALTIME_INTERNAL_URL;
    const secret = process.env.REALTIME_PUBLISH_SECRET;
    if (!base || !secret) return;

    const body = JSON.stringify({ payload });
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = crypto
        .createHmac('sha256', secret)
        .update(`${timestamp}.${body}`)
        .digest('hex');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);

    try {
        const response = await fetch(
            `${base}/internal/publish?competition=${encodeURIComponent(competitionId)}`,
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Realtime-Signature': `t=${timestamp},v1=${signature}`,
                },
                body,
                signal: controller.signal,
                cache: 'no-store',
            },
        );
        if (!response.ok) {
            console.warn('[realtime] publish failed', response.status);
        }
    } catch (error) {
        // Polling fallback and the next mutation will catch clients up.
        console.warn('[realtime] publish failed', error instanceof Error ? error.message : error);
    } finally {
        clearTimeout(timer);
    }
}
```

Call sites (publish after the transaction commits, before returning the response payload):

| Route | When |
| --- | --- |
| `src/app/api/live/route.ts` | `activate`, `select_batch`, `assign_batch`, `close`, `reset` |
| `src/app/api/judge/score/route.ts` | after the score upsert and summary recomputation |
| Admin participant edits | when `isJudged`, group, or batch changes |
| Admin judge assignment changes | when active judge count changes |
| Public registration approval | optional; leaderboard-relevant only |

Do not publish before the DB commit. If publishing fails, the client's next poll (fallback) or next mutation re-syncs.

### Phase 3 — Client channel + UI integration

`src/hooks/useLiveChannel.ts`:

```ts
'use client';

import { useEffect, useRef, useState } from 'react';

export type LiveChannelStatus = 'connecting' | 'open' | 'reconnecting' | 'fallback';

type Envelope<T> = {
    v: 1;
    seq: number;
    type: 'live.snapshot' | 'live.patch' | 'live.empty';
    data: T | null;
};

export function useLiveChannel<T>(competitionId: string, enabled = true) {
    const [data, setData] = useState<T | null>(null);
    const [status, setStatus] = useState<LiveChannelStatus>('connecting');
    const socketRef = useRef<WebSocket | null>(null);
    const attemptsRef = useRef(0);
    const seqRef = useRef(0);
    const closedRef = useRef(false);

    useEffect(() => {
        if (!enabled || !competitionId) return;
        closedRef.current = false;
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

        const scheduleReconnect = () => {
            if (closedRef.current) return;
            attemptsRef.current += 1;
            if (attemptsRef.current > 2) {
                setStatus('fallback'); // caller resumes usePolling
                return;
            }
            setStatus('reconnecting');
            const delay = Math.min(15_000, 500 * 2 ** attemptsRef.current) + Math.random() * 250;
            reconnectTimer = setTimeout(connect, delay);
        };

        const connect = async () => {
            try {
                const response = await fetch(
                    `/api/realtime/ticket?competitionId=${encodeURIComponent(competitionId)}`,
                    { credentials: 'same-origin' },
                );
                const ticket = await response.json();
                if (!response.ok) throw new Error(ticket.error || 'Ticket failed');

                const url = new URL('/ws', ticket.url.replace(/^http/, 'ws'));
                url.searchParams.set('competition', competitionId);
                url.searchParams.set('ticket', ticket.ticket);

                const socket = new WebSocket(url.toString());
                socketRef.current = socket;
                setStatus('connecting');

                socket.onopen = () => {
                    attemptsRef.current = 0;
                    setStatus('open');
                };
                socket.onmessage = (event) => {
                    const message = JSON.parse(event.data as string) as Envelope<T>;
                    if (message.type === 'live.empty') return;
                    if (message.seq <= seqRef.current) return;
                    seqRef.current = message.seq;
                    setData(message.data);
                };
                socket.onclose = (event) => {
                    socketRef.current = null;
                    if (closedRef.current) return;
                    if (event.code === 4001 || event.code === 4002) attemptsRef.current = 0;
                    scheduleReconnect();
                };
                socket.onerror = () => socket.close();
            } catch {
                scheduleReconnect();
            }
        };

        const wake = () => {
            if (document.visibilityState === 'visible' && socketRef.current?.readyState !== WebSocket.OPEN) {
                attemptsRef.current = 0;
                void connect();
            }
        };

        void connect();
        window.addEventListener('online', wake);
        document.addEventListener('visibilitychange', wake);

        return () => {
            closedRef.current = true;
            if (reconnectTimer) clearTimeout(reconnectTimer);
            socketRef.current?.close(1000, 'unmount');
            window.removeEventListener('online', wake);
            document.removeEventListener('visibilitychange', wake);
        };
    }, [competitionId, enabled]);

    return { data, status };
}
```

Integration pattern (keep the existing HTTP load for first paint and fallback):

```ts
const channel = useLiveChannel<LivePayload>(competition.id, REALTIME_ENABLED);

useEffect(() => {
    if (channel.data) setData(channel.data);
}, [channel.data]);

usePolling(load, channel.status === 'fallback' ? 3_000 : 15_000, {
    enabled: !REALTIME_ENABLED || channel.status === 'fallback',
    immediate: false,
});
```

Apply in this order:

1. `LiveStage.tsx` (internal stage). Lowest risk, highest demonstration value.
2. `admin/tabs/LiveTab.tsx` (admin receives the full payload).
3. `JudgeConsole.tsx`: subscribe for live-state and submitted-count changes; keep a slower workspace refresh (15 s) until a dedicated workspace patch is designed. Judges' own scoring remains optimistic as today.
4. `leaderboard/[slug]`: not converted to WS; use Phase 4 caching.

Grant of `NEXT_PUBLIC_REALTIME_ENABLED` is the kill switch. When false, the existing polling intervals remain untouched.

### Phase 4 — Leaderboard caching

The leaderboard is a read model optimized for anonymous viewers, not a socket surface.

- For `PUBLIC` visibility with no session: respond with
  `Cache-Control: public, s-maxage=3, stale-while-revalidate=30, stale-if-error=60`.
- For `PRIVATE` / code-gated responses: `Cache-Control: private, no-store`.
- Add an `ETag` derived from the newest `JudgeScore.updatedAt` in the payload; answer `304` when unchanged.
- If the app runs behind Cloudflare later, add a Worker cache rule keyed on `slug + groupId`; today Vercel's CDN honors `s-maxage`.
- Optional: on `close` / score publish, send a small `leaderboard.changed` event only to authenticated staff screens so their embedded previews refresh; anonymous pages rely on the 3 s cache.

Do not put the public leaderboard on WebSockets in v1. Hundreds or thousands of spectators would multiply connection state and fan-out for data that is not latency-critical.

### Phase 5 — Operations polish

- **Presence (optional):** derive counts from `ctx.getWebSockets()`; broadcast throttled presence on connect/close. Do not add heartbeats.
- **Turn alarms:** use `ctx.storage.setAlarm(Date.now() + timeout)` to auto-close stalled turns if product decides to automate what admins do manually today. `setAlarm` is one row write; avoid alarm loops.
- **Coalescing:** if score bursts create message storms, buffer broadcasts for 100–200 ms in memory while the room is active. Do not leave a timer running while idle.
- **Idempotency:** include an `eventId` in publishes; keep the last N IDs in storage and skip duplicates after retries.
- **Retention:** when a competition is archived, publish a `room.reset` or call `deleteAll()` after the retention window to release storage.
- **Analytics Engine:** emit counters for connects, publishes, resyncs, closes by code, and publish latency. Alert when fallback rate or publish failures exceed 1%.
- **Code updates:** Durable Object updates are deferred by default; hibernating WebSockets survive until the deferred update is applied. Keep protocol `v` and make clients reconnect. Deploy outside live competition windows.

---

## 9. Event flows

### 9.1 Live stage connect

```
Stage screen → Next /api/realtime/ticket (session or stage code)
             ← { url, ticket }
Stage screen → Worker /ws (ticket) → DO /ws
             ← live.snapshot (role-filtered)
```

### 9.2 Score submitted

```
Judge → POST /api/judge/score
      → Prisma transaction + summary
      → publishLiveState({ ...statePayload })
      → Worker verifies HMAC → DO /publish
      → DO seq+1, storage.put(snapshot), broadcast live.patch
      → Stage + admin + other judges receive the new summary
```

### 9.3 Network drop / mobile wake

```
Socket closes → client backoff (0.5 s, 1 s) → refetch ticket → reconnect
If two failures → status=fallback → usePolling resumes at 3 s
On visibilitychange → immediate reconnect attempt
On reconnect → live.snapshot
```

### 9.4 Gap detection

```
received seq 47, local seq 45 → send { type: 'resync' }
DO replies live.snapshot seq 47
If socket is down → GET /api/live (existing endpoint) once
```

---

## 10. Testing and acceptance criteria

### Unit

- Ticket sign/verify: tampered payload, wrong secret, expired, wrong `c`, wrong `iss`/`v`.
- Publish signature: valid, wrong body, stale timestamp, replayed header.
- Role filter: `stage` payload contains no `judges`, `questions`, live code, or notes.
- `seq` monotonicity across publishes and duplicate publishes.

### Local integration

```bash
cd workers/realtime
npm install
npx wrangler dev --port 8787

# other terminal, at repo root
NEXT_PUBLIC_REALTIME_URL=ws://127.0.0.1:8787 \
REALTIME_INTERNAL_URL=http://127.0.0.1:8787 \
REALTIME_TICKET_SECRET=dev-ticket-secret \
REALTIME_PUBLISH_SECRET=dev-publish-secret \
NEXT_PUBLIC_REALTIME_ENABLED=true \
npm run dev
```

Scenarios:

1. Open stage as admin and judge console as a judge; submit a score; stage updates in <1 s.
2. `select_batch` and `close` propagate to both.
3. Stop the Worker; stage falls back to polling and keeps working.
4. Restart the Worker; clients reconnect and resync.
5. Expire a ticket (wait 60 s) and force reconnect; a new ticket is fetched.
6. Private leaderboard remains `no-store`; public leaderboard is cached for ~3 s.

### Load and failure

- Publish throughput: 25–50 concurrent signed publishes, p95 handling < 100 ms.
- Fan-out: 500 sockets in one room, one publish per second for 10 minutes; no `overloaded` errors, p95 receive < 500 ms.
- Failure injection: kill the Worker mid-event, drop client networks, duplicate publishes, DO eviction during idle.

### Acceptance criteria

| Criterion | Target |
| --- | --- |
| Event → render, same region | p95 ≤ 500 ms |
| Event → render, cross-region | p95 ≤ 1 s |
| Live-path DB reads with 100 viewers | ≥ 95% reduction vs polling |
| WebSocket connect success (normal networks) | ≥ 99% |
| Fallback starts after failure | within ~2 attempts (≤ 3 s) |
| Stage payload leakage | zero judge identities/questions/codes |
| Idle cost per room | no duration billing (hibernation) |
| Publish retry safety | duplicate publish cannot corrupt `seq` |

---

## 11. Rollout and rollback

1. **Dark deploy:** Worker live, flag off; health and security checks only.
2. **Internal:** enable on the internal stage screen; keep polling fallback active.
3. **Judges:** enable in `JudgeConsole` for one organization/competition.
4. **Admin:** enable `LiveTab`.
5. **General:** enable after two live events with no publish failures and no leakage.
6. **Cleanup:** after a stable bake period, make WS the default and keep `/api/live` for resync; do not delete polling hooks until operationally confident.

Rollback: set `NEXT_PUBLIC_REALTIME_ENABLED=false` (and redeploy), or route the flag per surface. Because the DB remains authoritative and polling hooks are untouched, rollback is immediate and data-safe. If the publish secret leaks, rotate both Worker and app secrets; clients are unaffected.

---

## 12. Operations runbook

| Task | Command / action |
| --- | --- |
| Deploy | `cd workers/realtime && npx wrangler deploy` |
| Roll back Worker | `npx wrangler rollback` |
| Live logs | `npx wrangler tail` |
| Rotate ticket secret | put new secret + `_PREVIOUS`, deploy Worker, update app, remove old after 24 h |
| Rotate publish secret | same order; publishes fail closed but polling covers |
| Inspect a room | temporary admin-only `/internal/inspect` or `wrangler` DO storage query in non-prod |
| Incident | flip flag off; polling resumes; investigate with Worker logs |
| Cost guard | Durable Objects spending limit + Analytics Engine alerts |

Monitoring signals: connect rate, publish failure rate, DO overload errors, resync rate, fallback rate, p95 propagation latency, room count, storage per room.

---

## 13. Cost model

Official billing assumptions (Workers Paid, November 2026):

- Requests: 1M/month included, then $0.15/million. WebSocket incoming messages are billed at 20:1; outgoing messages and protocol pings are free.
- Duration: 400,000 GB-s/month included, then $12.50/million GB-s. Hibernating objects accrue no duration.
- SQLite storage: 25 billion row reads and 50 million row writes/month included; 5 GB-month; billing active since January 2026.

Illustrative load: 100 competitions per month, 50 staff/stage connections each, 200 publishes per competition.

| Dimension | Estimate | Included? |
| --- | --- | --- |
| Connection requests | 5,000 | Yes |
| Publish requests | 20,000 | Yes |
| Client messages (resync) | 20,000 → 1,000 billable | Yes |
| Active duration | ~700 s × 128 MB ≈ 90 GB-s | Yes |
| Storage | a few MB | Yes |

Result: within included limits → the **$5/month Workers Paid minimum**. Public audience traffic is absorbed by HTTP cache, not sockets. The real saving is database reads: ~200 queries/s during a 100-viewer event becomes near zero between mutations.

---

## 14. Alternatives

### 14.1 Stay on Vercel + Supabase — Supabase Realtime Broadcast

If the app remains on Vercel with Supabase Postgres, the recommended transport is Supabase Realtime Broadcast rather than this Worker gateway: clients subscribe to private per-competition channels, Next.js publishes the already-computed live payload over HTTP after each commit, and RLS on `realtime.messages` authorizes staff tokens minted by the app. No Durable Object or second deploy target is needed. Vercel Functions also support native WebSockets, but each connection is pinned to one instance, closes at the function duration limit, and has no cross-instance pub/sub, so it still requires Redis and a reconnect protocol.

Full design, custom JWT/RLS policies, publish helper, client hook, limits, and a comparison with Durable Objects: [realtime-vercel-supabase.md](./realtime-vercel-supabase.md).

### 14.2 Full Cloudflare migration

`@opennextjs/cloudflare` supports Next.js 16 (all minor/patch versions) on the Node.js runtime with App Router, route handlers, ISR, PPR, middleware, and static assets. A full migration would let the Next app call the room through a service binding (no HMAC publish), serve static assets from Cloudflare, and avoid egress fees.

Prerequisites and caveats:

- **Database:** use Hyperdrive for connection pooling; Prisma needs a driver adapter (for example `@prisma/adapter-pg`, plus the `driverAdapters` preview flag if required by the pinned version) because Prisma's native engine does not run on Workers. Verify the exact Prisma 6.4 adapter pairing before committing.
- **Email:** the `smtp` provider uses Nodemailer over raw TCP, which Workers do not support directly. Brevo/Resend HTTP APIs work; SMTP fallback would have to be dropped or proxied.
- **Build environment:** Windows local builds are best-effort per OpenNext; build in Linux CI. Worker size limit is 10 MiB compressed on Paid (3 MiB Free), so check the Next bundle.
- **PWA and assets:** `next-pwa` output must be served through Workers static assets correctly; test installability and cache updates.
- **Effort:** roughly 3–4 weeks including database adapter, build pipeline, and regression testing.

Recommendation: ship the hybrid first. Revisit full migration only if consolidating hosting, eliminating egress, or edge-rendering the portal becomes a priority of its own.

---

## 15. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Corporate/mobile networks block WebSockets | Two-attempt fallback to polling; visible connection state in dev builds |
| Mobile PWA suspends socket | Reconnect on `visibilitychange` and `online`; resync snapshot |
| Publish lost after DB commit | Polling fallback catches up; next mutation republishes; alert on publish failure rate |
| Duplicate/out-of-order publishes | Monotonic `seq`, client ignores older seq, optional idempotency IDs |
| Leaking judge data to stage | Role filter in DO + unit tests + payload denylist review |
| Ticket replay | 60 s TTL, competition binding, Origin allowlist, per-IP upgrade rate limit |
| Single room hot spot for huge finals | Public audience uses HTTP cache; staff sockets are few; shard only if measured |
| DO code update disconnects sockets | Deferred updates, protocol version, client auto-reconnect, deploy outside events |
| Clock skew breaks HMAC/tickets | ±300 s window for publish; tickets use server-issued `exp` with short TTL |
| Cost surprise from non-hibernating code | No `setInterval`/long timers in DO; spending limit; latency/usage alerts |
| Windows/OpenNext divergence (if full migration) | Linux CI build; local `wrangler dev` + standard Next dev |

---

## 16. Open questions

1. Will the realtime host be `rt.openmusabaqa.org`, and is the DNS zone already on Cloudflare?
2. Should stage-code devices get a `stage` ticket after ADR-013, or is every stage screen guaranteed a staff session?
3. Do judges need to see each other's submitted scores in realtime, or only counts?
4. Should stalled turns auto-close via DO alarms, or remain an admin action?
5. Is a public "live now" badge desirable on `/results`? If yes, it can use a cached HTTP endpoint, not sockets.
6. Do we want a Cloudflare Stream/Realtime integration for ceremonies later (separate budget and architecture)?

---

## 17. File map

New files:

| Path | Purpose |
| --- | --- |
| `workers/realtime/package.json` | Worker package (`wrangler`, `@cloudflare/workers-types`) |
| `workers/realtime/wrangler.toml` | Worker route, DO binding, SQLite migration |
| `workers/realtime/tsconfig.json` | Worker TypeScript config |
| `workers/realtime/src/index.ts` | Gateway: `/ws`, `/internal/publish`, `/health` |
| `workers/realtime/src/competition-room.ts` | Durable Object with hibernating WebSockets |
| `workers/realtime/src/ticket.ts` | HS256 ticket verification (WebCrypto) |
| `workers/realtime/src/signature.ts` | Publish HMAC verification |
| `src/lib/realtime-ticket.ts` | Server-only ticket signer |
| `src/lib/realtime-publish.ts` | Server-only publish helper |
| `src/app/api/realtime/ticket/route.ts` | Ticket issuance with existing access guards |
| `src/hooks/useLiveChannel.ts` | WebSocket hook with backoff + fallback |
| `.github/workflows/deploy-realtime.yml` | Optional CI deploy via `cloudflare/wrangler-action` |

Modified files:

| Path | Change |
| --- | --- |
| `src/app/live/[slug]/LiveStage.tsx` | Subscribe to live channel; polling fallback |
| `src/app/admin/tabs/LiveTab.tsx` | Subscribe; keep manual refresh |
| `src/app/judge/JudgeConsole.tsx` | Live-state updates; slower workspace refresh |
| `src/app/api/live/route.ts` | Publish after each committed action |
| `src/app/api/judge/score/route.ts` | Publish after score upsert |
| `src/app/api/public/competitions/[slug]/leaderboard/route.ts` | Cache headers + ETag for public boards |
| `.env.example` | Realtime env vars |
| `docs/README.md` | Documentation index |
| `docs/architecture.md` | Pointer to this document |
| `docs/decisions.md` | ADR-019 (proposed) |

---

## 18. References

- [Cloudflare Durable Objects — Use WebSockets (Hibernation API)](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [Cloudflare Durable Objects — Pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)
- [Cloudflare Durable Objects — Limits](https://developers.cloudflare.com/durable-objects/platform/limits/)
- [OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare)
- [Cloudflare Durable Objects — Code updates](https://developers.cloudflare.com/durable-objects/deployments/durable-objects-code-updates/)
- [Cloudflare Workers — Smart Placement](https://developers.cloudflare.com/workers/configuration/smart-placement/)