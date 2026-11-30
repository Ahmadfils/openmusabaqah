# Realtime runbook — Supabase Broadcast on Vercel

Status: implemented behind `NEXT_PUBLIC_REALTIME_ENABLED` (default `false`) on 2026-11-28. Polling remains the snapshot and fallback transport. Do not enable in production until the staging smoke test and the two-browser acceptance check pass.

Design: [realtime-vercel-supabase.md](./realtime-vercel-supabase.md). Decision: ADR-020 in [decisions.md](./decisions.md).

> Checkout note: this runbook retains the original links to the design, ADR, policy SQL, smoke script, and route files. If those files are absent from the current branch, restore the realtime implementation before running the smoke test. The signing-key troubleshooting is standalone and can be used immediately.

## What moves onto Realtime

| Surface | Channel | While connected | Fallback |
| --- | --- | --- | --- |
| `/live/[slug]` venue screen | `competition:<id>:stage` (filtered payload) | patches + 15 s safety poll | 3 s polling |
| Admin → Live stage tab | `competition:<id>:staff` (full payload) | patches + 15 s safety poll | 3 s polling |
| `/judge` console | `competition:<id>:staff` (aggregate slice) | patches + 15 s safety poll | 3 s polling |
| Public leaderboard | — | unchanged | 5 s polling |

The judge console never receives per-judge points. It applies the active participant's aggregate progress locally and keeps the rest of its workspace from HTTP. Non-active participant edits and judge enable/disable are corrected by the 15 s poll.

## 1. Choose one JWT signing method

Supabase must trust the tokens minted by `GET /api/realtime/token`. Pick **one** method per project. ES256 wins when both are configured.

### HS256 — legacy JWT secret (simplest)

1. Supabase Dashboard → Project Settings → **JWT Keys** (or **API Keys**) → copy the **legacy JWT secret**.
2. Set `SUPABASE_JWT_SECRET` in Vercel.
3. If the legacy secret was already revoked, use ES256 instead.

### ES256 — app-owned P-256 key (recommended long term)

1. Generate a P-256 private JWK:

   ```bash
   npx supabase gen signing-key --algorithm ES256
   ```

   Or use the repository generator, which always sets a UUID v4 `kid`:

   ```bash
   node scripts/generate-supabase-jwt-key.mjs
   ```

   The result has this shape. Save it before importing; Supabase cannot export an imported private key.

   ```json
   {
     "kty": "EC",
     "kid": "3a18cfe2-7226-43b0-bbb4-7c5242f2406e",
     "d": "...",
     "crv": "P-256",
     "x": "...",
     "y": "..."
   }
   ```

   **`kid` must be a UUID v4.** A readable value such as `"openmusabaqa-realtime"` — used by an earlier version of this runbook — is rejected with `private_jwk.kid: Invalid UUID`.

   If you already generated a key and only the `kid` is wrong, repair it without changing the key material:

   ```bash
   node -e "
   const fs = require('fs');
   const { randomUUID } = require('crypto');
   const path = process.argv[1];
   const jwk = JSON.parse(fs.readFileSync(path, 'utf8'));
   jwk.kid = randomUUID();
   fs.writeFileSync(path, JSON.stringify(jwk, null, 2) + '\n');
   console.log('kid =', jwk.kid);
   " .secrets/private.jwk.json
   ```

2. Validate before importing:

   ```bash
   node -e "
   const fs = require('fs');
   const jwk = JSON.parse(fs.readFileSync(process.argv[1], 'utf8'));
   const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
   const required = ['kty', 'kid', 'd', 'crv', 'x', 'y'];
   const missing = required.filter((key) => !jwk[key]);
   if (jwk.keys) throw new Error('This is a JWKS. Paste one private JWK, not a keys array.');
   if (missing.length) throw new Error('Missing fields: ' + missing.join(', '));
   if (jwk.kty !== 'EC') throw new Error('kty must be EC');
   if (jwk.crv !== 'P-256') throw new Error('crv must be P-256');
   if (!uuid.test(jwk.kid)) throw new Error('kid is not a UUID v4: ' + jwk.kid);
   for (const field of ['d', 'x', 'y']) {
     if (typeof jwk[field] !== 'string' || jwk[field].length !== 43) {
       throw new Error(field + ' must be a 43-character base64url string');
     }
   }
   console.log('OK', { kid: jwk.kid, kty: jwk.kty, crv: jwk.crv });
   " .secrets/private.jwk.json
   ```

3. Dashboard → Project Settings → **JWT Signing Keys** → **Create standby key** → **Import an existing private key**. Paste the full JWK including the outer `{}` and the `d` field. Do not paste a `{"keys":[...]}` JWKS.
4. Wait about **5 minutes**. Supabase throttles signing-key state changes.
5. **Rotate** to the imported key. The previous key becomes **Previously used** and still validates existing tokens.
6. Set `SUPABASE_JWT_PRIVATE_JWK` to the JSON (single line) and `SUPABASE_JWT_KID` to the same `kid` in Vercel. Never expose either value to the browser.
7. Keep the previous key until the staging smoke test passes and every token signed by it has expired (access-token lifetime plus 15 minutes), then revoke it.

Verify the project publishes the key:

```bash
curl -s https://<project-ref>.supabase.co/auth/v1/.well-known/jwks.json \
  | jq '.keys[] | {kid, alg, kty, crv}'
```

The JWT header must carry the same values:

```json
{ "alg": "ES256", "kid": "<same-uuid>", "typ": "JWT" }
```

If the app signs with Node's `crypto.sign`, pass `dsaEncoding: 'ieee-p1363'`. The default DER encoding is not valid JWS ES256 and will fail verification.

## 2. Environment

Set these for the deployment under test (and locally when testing):

```dotenv
NEXT_PUBLIC_SUPABASE_URL="https://<project-ref>.supabase.co"
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."
SUPABASE_SECRET_KEY="sb_secret_..."          # server only
SUPABASE_JWT_SECRET="..."                    # or the ES256 pair below
SUPABASE_JWT_PRIVATE_JWK="..."               # single-line private JWK
SUPABASE_JWT_KID="..."                       # must equal the JWK kid
NEXT_PUBLIC_REALTIME_ENABLED="false"         # flip to true only after step 5
```

`NEXT_PUBLIC_*` values are inlined at build time. Changing the flag or the URL/key requires a redeploy.

## 3. Apply the Realtime RLS policies

Open the Supabase SQL editor and run [`supabase/realtime-policies.sql`](../supabase/realtime-policies.sql).

Rules:

- This file is **not** a Prisma migration. Do not move it into `prisma/migrations`. `prisma migrate deploy` must not apply it.
- Do **not** run `alter table realtime.messages enable row level security`. Supabase already enables it and the statement fails.
- Do **not** add an insert policy. Only the server publishes, using the secret key.
- Verify:

  ```sql
  select polname, polcmd from pg_policy where polrelid = 'realtime.messages'::regclass;
  select relrowsecurity from pg_class where oid = 'realtime.messages'::regclass;
  ```

  Expected: `relrowsecurity = true`, two `SELECT` policies, no `INSERT` policy.

The policies compare the JWT's `competition_id` and `app_role` claims with the topic. Missing claims collapse to `''` and match nothing (fail closed). A token for competition A cannot read competition B; a stage token cannot read `:staff`.

### RLS scope: why not the domain tables

Browsers never call PostgREST; all domain access goes through Next.js + Prisma behind `src/lib/access.ts` (ADR-001). Enabling RLS on `public` tables would only add defense in depth if Prisma connects as a role that bypasses RLS. Supabase's `postgres` role does; a least-privilege application role may not. Deny-all domain RLS is documented as optional, commented SQL at the bottom of the policy file. Do not apply it without confirming the `DATABASE_URL` role.

## 4. Disable public channels

Dashboard → **Realtime** → Settings → turn **Allow public access** off. Without this, private-channel authorization is not enforced and the policies protect nothing.

## 5. Enable the flag

1. Confirm the unit tests: `npm test` (JWT signing + revision + judge reducer).
2. Set `NEXT_PUBLIC_REALTIME_ENABLED="true"` in Vercel and redeploy.
3. `/admin → Live stage` and `/judge` show a **Realtime** badge; `/live/[slug]` stays visually unchanged.
4. If the badge shows **Polling**, the socket or token failed and the app is on 3 s polling. Check the browser console and Vercel logs.

## 6. Smoke test (acceptance gate)

Use a dedicated staging competition. The script logs in, mints staff and stage tokens, checks the RLS matrix, publishes over REST, and measures delivery.

```bash
APP_URL="https://<staging-host>" \
SUPABASE_URL="https://<ref>.supabase.co" \
SUPABASE_PUBLISHABLE_KEY="sb_publishable_..." \
SUPABASE_SECRET_KEY="sb_secret_..." \
TEST_USERNAME="admin" \
TEST_PASSWORD="..." \
TEST_COMPETITION_ID="<competition-id>" \
# optional:
# TEST_OTHER_COMPETITION_ID="<second-id>"
# SMOKE_ROTATE_CODE=true TEST_SLUG="<slug>" TEST_STAGE_CODE="<code>"
node scripts/realtime-smoke.mjs
```

Expected automated checks:

- anonymous is rejected on `:staff`;
- a stage token is rejected on `:staff`;
- staff subscribes and receives a REST publish in under 3 s;
- a client `send()` on a private channel is denied (no insert policy);
- a staff token is rejected on another competition;
- a stage token subscribes to `:stage` and receives a publish;
- a bad secret cannot publish;
- optionally, rotating the stage code blocks new token requests from the old stage cookie.

Manual checks that remain:

- **Expired token**: wait for the 10-minute TTL; the socket drops and the client returns to polling/reconnects.
- **Reconnect**: put a laptop to sleep or toggle the network; on wake the next poll returns the snapshot and the badge returns to Realtime.
- **Two browsers**: open the stage with a code and the judge console as a judge. Activate a participant and select a batch on the stage; the judge should follow within a second. Submit a score as one judge; the other judge and the admin should see the count change without a 3 s wait.

## 7. Rollback

1. Set `NEXT_PUBLIC_REALTIME_ENABLED="false"` and redeploy.
2. Polling (3 s) is immediately authoritative; no schema or data rollback is needed.
3. The policies can stay. They only govern private Realtime channels and cost nothing while unused.

## Operations and limits (Free plan)

- **200 concurrent connections**, 100 messages/s, 256 KB payload, 100 channels per connection.
  - Each browser tab on the stage or staff console counts as one connection. Beyond 200, new sockets fail and those clients fall back to 3 s polling.
  - Each mutation publishes two messages (staff + stage), well below 100/s.
- **Project pausing**: Free projects pause after about a week without activity. Wake the project before an event (dashboard or a request) or upgrade for the event.
- **Region**: keep the Vercel function region close to the Supabase project to keep patch latency low. Vercel → Project → Settings → Functions can pin a region on paid plans; on Hobby the default is close to the user.
- **Token lifetime**: 10 minutes, refreshed at 8 minutes. Revoking a user (`sessionVersion++`) or ending an organization blocks the next token. A live socket drops at token expiry.
- **Code rotation**: regenerating the live stage code blocks new token requests immediately, but an already-issued stage token remains valid until it expires (≤ 10 minutes).
- **Publish timing**: mutations schedule the publish with `after()`, so it runs after the response. A failed publish is logged as `[realtime] publish failed` and polling catches up.

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Badge stays **Polling** | Token route logs: missing signing config (500), no access (403), or the DB competition/org is inactive (404). |
| Token route 500 "Realtime is not configured" | Set exactly one signing method; ES256 needs both the JWK and the kid. |
| `CHANNEL_ERROR` on subscribe | Policy missing, public access still enabled, token signed by an untrusted key, wrong `kid`, or the project is paused. |
| No messages, subscription fine | `SUPABASE_SECRET_KEY` missing/wrong, wrong project URL, or the publish failed (check Vercel logs). |
| Publish 401/403 | Use the secret key (`sb_secret_...`), not the publishable key. |
| Stage shows stale state | Check that the stage topic receives patches; the stage is always filtered and staff does not replace it. |
| Too many connections | The Free plan cap; clients fall back to polling. Upgrade or reduce open staff tabs. |
| `private_jwk.kid: Invalid UUID` | `kid` is missing or not a UUID. Set it to `crypto.randomUUID()` and re-import; see below. |
| Import JSON parse error | The JSON was quoted or escaped by the shell. Paste raw JSON including the outer braces. |
| `Create standby key` succeeds but rotation is greyed out | Supabase throttles signing-key state changes for about 5 minutes. Wait, then rotate. |
| `Missing fields: d` or "unexpected token" | A public JWK or a JWKS was pasted. Paste one private JWK with `d`, `x`, and `y`. |
| `signing method HS256 is invalid` | Tokens are still HS256 after the legacy secret was revoked. Sign ES256 with the imported key. |
| `invalid JWT: unable to parse or verify signature` | Header `kid` does not match an advertised key, the wrong private key is configured, or the JWKS cache is stale. |
| `auth.uid()` is null | `sub` is not a UUID. Use a UUID subject or read a custom claim instead. |
| `Invalid key usage` when signing with jose/Deno | Add `use: "sig"` and `key_ops: ["sign"]` before `importJWK`. |
| Private key lost | Supabase cannot export an imported key. Create a new standby key, rotate, and let old tokens expire. |

### Fixing `private_jwk.kid: Invalid UUID`

The P-256 key material is fine; Supabase validates the JWK's `kid` as a UUID before import. The earlier runbook's one-liner used `kid: "openmusabaqa-realtime"`, which fails this check.

1. Generate a new compliant key with `npx supabase gen signing-key --algorithm ES256` or `node scripts/generate-supabase-jwt-key.mjs`.
2. Or repair the existing JWK's `kid` with the `randomUUID()` command in section 1. Do not change `d`, `x`, `y`, `crv`, or `kty`.
3. Validate the JSON with the command in section 1.
4. Import the single private JWK, wait 5 minutes, then rotate.
5. Confirm the `kid` is present in `/auth/v1/.well-known/jwks.json` and use the same `kid` in the JWT header.

If the key was already imported under a non-UUID `kid`, do not attempt to edit it in place. Create a new standby key with the corrected JWK and keep the old key until it is revoked.

JWKS caching is about 10 minutes at Supabase's edge, plus up to 10 minutes in the JS client. Allow that window before diagnosing a freshly rotated key as broken.

## Security checklist

- `SUPABASE_SECRET_KEY` and the JWT signing material exist only in server env, never `NEXT_PUBLIC_*`.
- The private JWK is a signing key. Do not log it, commit it, or paste it into tickets or chat. `.secrets/` and `*.jwk.json` are gitignored; back it up in a secret manager.
- The JWK `kid` is a UUID v4 and matches the JWT header.
- Import one private JWK with `d`; never paste a JWKS or a public-only key.
- Token route reuses `getSession` + `hasCompetitionAccess`; stage tokens also require `publicLiveStage`, a non-null code, and the code cookie.
- Stage tokens carry `app_role: stage` and can read only `:stage`.
- Stage payloads are filtered server-side (no judges, questions, or average) on both the HTTP snapshot and the broadcast.
- No authenticated insert policy; publishing uses the secret key only.
- Token TTL ≤ 15 minutes; refresh before expiry.
- Publish is non-throwing and time-bounded (1.5 s).
- Rotate signing keys at least annually and outside live events.
- Unit tests cover signing and the judge reducer; the staging smoke test covers the RLS matrix.

## References

- [Supabase JWT Signing Keys](https://supabase.com/docs/guides/auth/signing-keys)
- [Supabase Realtime Authorization](https://supabase.com/docs/guides/realtime/authorization)
- [Supabase Realtime Broadcast](https://supabase.com/docs/guides/realtime/broadcast)
- [Supabase CLI reference](https://supabase.com/docs/reference/cli/introduction)
