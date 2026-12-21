# API Reference

All endpoints return JSON. Errors use `{ "error": "message" }` with the statuses described in [architecture.md](./architecture.md#error-model). Authentication uses the `om_session` cookie.

Guard shorthand:

- **Public** — no session.
- **Session** — any authenticated user.
- **Org admin** — `ADMIN` of the target organization.
- **Manager** — `ADMIN` of the organization or `SUPERADMIN`.
- **Judge** — `JUDGE` with an active assignment for the competition.
- **Scoring access** — active assigned judge, owning-org admin, or superadmin.
- **Competition access** — superadmin, owning-org admin, or actively assigned judge.

---

## Authentication

### `POST /api/auth/login`

Public. Body:

```json
{ "username": "admin", "password": "Admin@123" }
```

Response: `{ user, redirectTo }`. Sets the session cookie. Returns `401` for invalid credentials and `429` after 10 failed attempts in 15 minutes for the same IP + username.

### `POST /api/auth/logout`

Session. Clears the cookie. Response: `{ "ok": true }`.

### `GET /api/auth/me`

Public. Response: `{ user: SessionUser | null }`.

### `POST /api/auth/register-organization`

Public. Creates an organization and its first admin, then signs the admin in.

```json
{
  "organizationName": "Al-Noor Center",
  "organizationEmail": "contact@alnoor.org",
  "organizationPhone": "+000000000",
  "country": "Country",
  "city": "City",
  "address": "Optional",
  "displayName": "Admin Name",
  "username": "optional.username",
  "password": "Password123"
}
```

Response `201`: `{ organization, user, redirectTo: "/admin" }`. Conflicts return `409`.

---

## Admin — competitions

### `GET /api/admin/competitions`

Manager. Lists competitions for the caller's organization (superadmin sees all, optionally filtered by `?organizationId=`). Includes organization summary and counts of groups, participants, questions, and judge assignments.

### `POST /api/admin/competitions`

Manager. Body:

```json
{ "name": "Ramadan Qur'an Contest", "slug": "optional-slug", "description": "Optional" }
```

Superadmin must also send `organizationId`. New competitions start as `DRAFT` with default criteria. Response `201` with the competition.

### `GET /api/admin/competitions/[id]`

Manager. Full detail: organization, groups with counts, judge assignments with users, live state, counts, normalized `scoringCriteria`, and `activeJudgeCount`.

### `PUT /api/admin/competitions/[id]`

Manager. Accepts any subset of:

| Field | Type |
| --- | --- |
| `name` | string (2–120) |
| `slug` | string (slugified, globally unique) |
| `description` | string or null |
| `status` | `DRAFT` \| `ACTIVE` \| `COMPLETED` \| `ARCHIVED` |
| `leaderboardVisibility` | `PUBLIC` \| `PRIVATE` \| `HIDDEN_POINTS` |
| `publicRegistration`, `registrationOpen`, `publicLiveStage` | boolean |

Enabling `publicLiveStage` generates a 6-character `liveStageCode` if the competition does not have one yet.
| `pointsMode` | `FIXED` \| `PERCENT` |
| `themeColor`, `logoUrl` | string or null |
| `scoringCriteria` | array of `{ key, label, max, weight }` |

Returns the updated detail.

### `POST /api/admin/competitions/[id]/live-code`

Manager. Generates and stores a new 6-character alphanumeric live stage code (ambiguous characters such as `0/O` and `1/I` are excluded). Returns `{ id, liveStageCode, publicLiveStage }`. Regenerating invalidates every cookie issued with the old code.

### `DELETE /api/admin/competitions/[id]`

Manager. Deletes the competition and cascades groups, questions, participants, scores, assignments, and live state.

---

## Admin — groups

### `GET /api/admin/groups?competitionId=...`

Manager. Groups with participant and question counts.

### `POST /api/admin/groups`

Manager. `{ competitionId, name, description? }`. `409` on duplicate name within the competition.

### `PUT /api/admin/groups`

Manager. `{ id, name, description? }`.

### `DELETE /api/admin/groups?id=...`

Manager. `409` if the group still contains participants or questions.

---

## Admin — questions

Questions are rows within a batch `(groupId, number)`.

### `GET /api/admin/questions?competitionId=...&groupId=...`

Manager. Optional `groupId` filter. Ordered by group, batch number, creation time.

### `POST /api/admin/questions`

Manager. Body:

```json
{
  "competitionId": "...",
  "groupId": "...",
  "number": 1,
  "surah": "Al-Fatiha",
  "surahArabic": "الفاتحة",
  "surahNumber": 1,
  "startAyah": 1,
  "endAyah": 7,
  "difficulty": "easy"
}
```

`number` 1–999, `surahNumber` 1–114, ayah values 1–286, `difficulty` `easy`/`medium`/`hard` (default `medium`). End ayah must be ≥ start ayah.

### `PUT /api/admin/questions`

Manager. Same fields plus `id`; requires `groupId`. Optional `isUsed` boolean to manually mark a batch row used/available.

### `DELETE /api/admin/questions?id=...`

Manager. Deletes one question row.

---

## Admin — participants

### `GET /api/admin/participants?competitionId=...&groupId=...&status=...&judged=...&q=...&page=...&pageSize=...`

Manager. Paginated (`pageSize` 1–100, default 20). `q` searches name, identifier, and registration code (case-insensitive). `judged=true|false` filters the judged flag. Response:

```json
{
  "items": [
    {
      "id": "...", "name": "...", "judged": false,
      "submittedCount": 1, "judgeCount": 2, "complete": false, "average": null,
      "judgeScores": [{ "points": 88, "judge": { "displayName": "...", "role": "JUDGE" } }]
    }
  ],
  "total": 42, "page": 1, "pageSize": 20, "totalPages": 3,
  "summary": { "pending": 2, "approved": 38, "rejected": 2, "judged": 15 }
}
```

`submittedCount` counts current-attempt judge-role scores only.

### `POST /api/admin/participants`

Manager. Body:

```json
{
  "competitionId": "...",
  "name": "Participant",
  "identifier": "optional-unique-per-competition",
  "birthday": "15/03/2010",
  "country": "...",
  "city": "...",
  "phone": "...",
  "groupId": "...",
  "surahNumber": 36,
  "surahName": "Yasin",
  "desiredGroupIds": [],
  "status": "APPROVED"
}
```

`status` defaults to `APPROVED`. `surahNumber`/`surahName` are the participant's optional level (1–114); `batchNumber` is assigned by staff rather than at registration. Response `201`.

### `PUT /api/admin/participants`

Manager. Send `id` plus any subset of `name`, `identifier`, `birthday`, `country`, `city`, `phone`, `groupId`, `batchNumber`, `surahNumber`, `surahName`, `desiredGroupIds`, `status`, `isJudged`, `photo` (compressed data URL), `removePhoto`.

- `isJudged: true` marks the participant judged, marks their current batch used, and closes the live turn if they are active.
- `isJudged: false` reopens the participant: clears their batch, sets `reopenedAt`, keeps historical scores but excludes them from the new attempt, and resets the live state if they were active.

### `GET /api/admin/participants/export?competitionId=...&...`

Manager. Accepts the same `groupId`, `status`, and `q` filters as the list but returns every matching row (up to 5000) for client-side export:

```json
{
  "competitionName": "...",
  "organizationName": "...",
  "groupName": "All groups",
  "items": [{ "id": "...", "name": "...", "phone": "...", "city": "...", "birthday": "15/03/2010", "groupName": "..." }]
}
```

`groupName` is the selected group's name, or `All groups` when unfiltered. The participants list builds Excel (`xlsx`) and PDF (`jspdf` + `jspdf-autotable`) files from this payload; the PDF header uses the platform icon and organization name, the title is the group name, and the footer shows `OpenMusabaqa` plus `Page X of Y`.

### `DELETE /api/admin/participants?id=...`

Manager. Deletes the participant, their scores, and clears the live state if they were active.

---

## Admin — judges and assignments

### `GET /api/admin/judges?q=...&active=...&assignedTo=...&assigned=...&page=...&pageSize=...`

Org admin. Paginated judges in the organization with assignments. `q` searches display name, username, and email. `active=true|false` filters access. `assignedTo=<competitionId>` with `assigned=true|false` filters judges assigned/not assigned to that competition. Response: `{ items, total, page, pageSize, totalPages }`.

### `POST /api/admin/judges`

Org admin. Body:

```json
{
  "displayName": "Judge Name",
  "username": "optional",
  "password": "optional",
  "email": "optional",
  "phone": "optional",
  "competitionIds": ["..."]
}
```

If username is omitted, one is generated and made unique. If password is omitted, `generatedPassword` is returned once in the response. All competition IDs must belong to the organization.

### `PUT /api/admin/judges/[id]`

Org admin. Accepts any subset:

| Field | Effect |
| --- | --- |
| `displayName`, `email`, `phone` | Profile fields |
| `username` | Unique normalized username |
| `password` | Sets a new password and revokes sessions |
| `resetPassword: true` | Generates a password, returns `generatedPassword`, revokes sessions |
| `isActive` | Disable/enable; disabling revokes sessions |

### `GET /api/admin/assignments?competitionId=...`

Manager. Lists assignments with user summaries.

### `POST /api/admin/assignments`

Manager. `{ competitionId, judgeId }`. Upserts an active assignment. Judge must be active and in the same organization.

### `DELETE /api/admin/assignments?competitionId=...&judgeId=...`

Manager. Deletes the assignment.

---

## Live stage (internal)

Staff control the stage; viewers can watch it read-only after entering the competition's live stage code (issued by `POST /api/live/access`). All mutating actions still require competition access.

### `GET /api/live?competitionId=...&stage=1`

Staff competition access returns the full payload below. A valid live stage cookie (when `publicLiveStage` is enabled and a code was accepted) returns the **stage-filtered** payload: `judges`, `questions`, and `participant.average` are omitted, even if `stage=1` is left off. Staff may add `stage=1` to request the same lean shape for the venue screen.

```json
{
  "competitionId": "...",
  "revision": "2026-01-01T00:00:00.000Z",
  "state": { "competitionId": "...", "currentGroupId": null, "currentParticipantId": null, "currentBatchNumber": null, "status": "inactive", "updatedAt": "..." },
  "judgeCount": 2,
  "judges": [{ "id": "...", "username": "...", "displayName": "..." }],
  "participant": {
    "id": "...", "name": "...", "identifier": null, "groupId": "...", "batchNumber": 1,
    "group": { "name": "..." }, "isJudged": false, "judgedAt": null, "reopenedAt": null,
    "submittedCount": 1, "complete": false, "average": null
  },
  "batches": [{ "batchNumber": 1, "isUsed": false }],
  "questions": [
    { "id": "...", "number": 1, "surah": "Al-Faatiha", "surahArabic": "الفاتحة", "surahNumber": 1, "startAyah": 1, "endAyah": 7, "difficulty": "medium", "isUsed": false }
  ]
}
```

`revision` is the newest database timestamp that can change the payload (live state, active participant, or active scores). Clients ignore snapshots and patches older than the last applied revision. `participant` is `null` when nobody is active. `batches` are for the active group; `questions` are the active batch's passage rows. Legacy `batch_selected` states are returned as `judging`.

### `POST /api/live/access`

Public. Body `{ slug, code }`. Validates the competition's `publicLiveStage` flag and `liveStageCode`, then sets an http-only, 12-hour `om_live_<competitionId>` cookie signed with `AUTH_SECRET`. The cookie allows `GET /api/live` but never the mutating actions. Failed attempts are rate-limited per IP + slug (8 per 10 minutes). Returns `{ ok: true, competitionId }` or `403`.

### `POST /api/live`

Body: `{ competitionId, action, ... }`.

| Action | Guard | Body | Effect |
| --- | --- | --- | --- |
| `activate` | Competition access | `currentParticipantId` | Activates an approved, not-judged participant with a group; status `waiting_batch`; clears the batch. |
| `select_batch` | Competition access | `batchNumber` | Participant picks a number; requires `waiting_batch`, an existing unused batch in the active group; status `judging`. |
| `assign_batch` | Competition access | `batchNumber` | Staff override; same validation, allowed while waiting or judging. |
| `close` | Manager | — | Marks the active participant judged, marks the batch used, status `completed`. Used when judges are not scoring. |
| `reset` | Competition access | — | Clears participant/group/batch; status `inactive`. |

All actions return the staff payload (including `revision`) and schedule a best-effort Realtime publish after the response. `activate` rejects judged participants and participants without a group.

### `GET /api/realtime/token?competitionId=...&surface=staff|stage`

Mints a 10-minute Supabase Realtime JWT for private channels. `surface` defaults to `staff`.

- `staff` requires competition access (`ADMIN` for the owning organization, `JUDGE` with an active assignment, or `SUPERADMIN`).
- `stage` also accepts a code holder, but only when the competition has `publicLiveStage`, a non-null `liveStageCode`, and the `om_live_<competitionId>` cookie. Code holders receive a stage-scoped token.
- Claims: `role` and `aud` are `authenticated`, `sub` is the user id (or `stage:<competitionId>`), plus `app_role` (`admin|judge|superadmin|stage`) and `competition_id`. Policies on `realtime.messages` compare those claims with the topic.
- Returns `{ "token": "...", "expiresIn": 600 }` with `Cache-Control: no-store`. Returns `500` when no signing method is configured.

---

## Judge

### `GET /api/judge/competitions`

Scoring access. Judges see non-archived competitions with an active assignment; admins see all non-archived competitions in their organization; superadmins see all.

### `GET /api/judge/workspace?competitionId=...&groupId=...`

Scoring access. Returns:

- `competition` with normalized criteria, points mode, visibility, organization name, groups;
- `judgeCount` (active judges);
- `participants` (non-rejected) with `isJudged`, `submittedCount` (judge-role current-attempt scores), `complete`, `average` (when judged/complete), and `myScore` (the caller's score only);
- `batches` grouped by group with `isUsed` and the full passage questions (`surah`, `surahArabic`, `surahNumber`, `startAyah`, `endAyah`, `difficulty`);
- `liveState` (legacy `batch_selected` normalized to `judging`);
- `judges` (id, username, displayName, role) of active assignments;
- `revision` (newest live-state/active-participant/score timestamp) and `updatedAt`.

The judge console subscribes to the `competition:<id>:staff` Realtime topic and applies the active participant's aggregate progress locally. `revision` lets it ignore a workspace snapshot that is older than the last applied patch.

### `POST /api/judge/score`

Scoring access. Body:

```json
{
  "competitionId": "...",
  "participantId": "...",
  "batchNumber": 2,
  "criteria": { "tajweed": 27, "memorization": 65 },
  "notes": "Optional"
}
```

- `criteria` values must cover every configured criterion, be ≥ 0, ≤ `max` in `FIXED` mode or ≤ 100 in `PERCENT` mode.
- `batchNumber` defaults to the participant's assigned batch.
- Rejected participants return `409`.
- Admin scores are stored like judge scores but do not count toward `progress.submittedCount`.
- When all active assigned judges have submitted current-attempt scores, the API marks the participant judged and the batch used (if the participant is active, the live state becomes `completed`).

Response:

```json
{
  "score": { "id": "...", "points": 92, "criteria": { "tajweed": 27, "memorization": 65 }, "...": "..." },
  "progress": { "submittedCount": 2, "judgeCount": 2, "complete": true },
  "completedNow": true,
  "judged": true,
  "maxPoints": 100,
  "average": 88.5
}
```

`average` includes all current-attempt scores (judges + admin) and is `null` until the participant is judged or every judge has submitted.

### `POST /api/judge/participants`

Scoring access. Creates an `APPROVED` participant. Accepts `competitionId`, `name`, `identifier`, `birthday`, `country`, `city`, `phone`, `photo`, `groupId`, `batchNumber`.

### `PUT /api/judge/participants`

Scoring access. Accepts `id` plus `name`, `identifier`, `birthday`, `country`, `city`, `phone`, `photo`, `removePhoto`, `groupId`, `batchNumber`, `surahNumber`, `surahName`. Status and judged changes are not allowed here; admins use `/api/admin/participants`.

### `DELETE /api/judge/participants?id=...`

Scoring access. Deletes the participant and their scores.

---

## Mushaf

Both routes require a signed-in session and return `404` when `MUSHAF_ENABLED=false`.

### `GET /api/mushaf/pages/[page]`

Returns the verified page image bytes for page `1..604`. Acquisition order: Supabase Storage → primary CDN → fallback mirror, each validated against the committed dimensions/checksum.

Headers: `Content-Type: image/png|image/webp`, `Cache-Control: private, max-age=31536000, immutable`, `ETag` (sha256), and `X-Mushaf-Page`, `X-Mushaf-Edition`, `X-Mushaf-Version`, `X-Mushaf-Format`, `X-Mushaf-Source` (`storage|jsdelivr|raw-github`), `X-Mushaf-Storage` (`hit|stored|exists|degraded|disabled|invalid`), `X-Mushaf-Sha256`.

Errors: `400` invalid page, `401` unauthenticated, `404` disabled, `502` all sources unavailable.

### `GET /api/mushaf/health`

Returns `{ enabled, edition: { id, version, format, label, generatedAt }, counts, providers, storage: { configured, bucket, repairEnabled }, checksumVerification }`. Used for deployment checks; never includes keys.

## Public

### `GET /api/public/competitions`

Public. Lists non-archived competitions belonging to active organizations, with organization name, group/participant counts and the `publicLiveStage` flag (never the code).

### `GET /api/public/competitions/[slug]`

Public. Competition details and groups; organization limited to name/city/country. `404` if the competition or organization is inactive.

### `POST /api/public/competitions/[slug]/register`

Public. Body:

```json
{
  "name": "Participant",
  "birthday": "15/03/2010",
  "country": "...",
  "city": "...",
  "phone": "optional",
  "desiredGroupIds": ["..."],
  "surahNumber": 36,
  "surahName": "Yasin"
}
```

Requires `publicRegistration`, `registrationOpen`, non-closed status, and at least one valid desired group. The registration page now sends a single desired group and an optional `surahNumber` (1–114) with its display `surahName`. Creates a `PENDING` participant. Response `201`:

```json
{
  "participant": { "id": "...", "name": "...", "registrationCode": "OM-XXXXXXXX", "status": "PENDING" },
  "competition": { "name": "...", "slug": "..." },
  "message": "Registration received. Keep your reference code."
}
```

### `GET /api/public/competitions/[slug]/leaderboard?groupId=...`

Public unless visibility is `PRIVATE`. `groupId` selects one group; `unassigned` selects participants without a group. When omitted, the first populated group is selected. Ranks are computed inside the selected group only.

```json
{
  "competition": { "id": "...", "name": "...", "slug": "...", "status": "ACTIVE", "leaderboardVisibility": "PUBLIC", "organizationName": "..." },
  "groups": [
    { "id": "...", "name": "Huffaz", "count": 12 },
    { "id": "unassigned", "name": "Unassigned", "count": 1 }
  ],
  "selectedGroupId": "...",
  "rows": [
    {
      "id": "...", "name": "...", "registrationCode": "OM-XXXXXXXX",
      "groupId": "...", "groupName": "Huffaz", "status": "APPROVED",
      "submittedCount": 2, "judgeCount": 2, "complete": true, "judged": true,
      "average": 91.5, "pointsVisible": true, "rank": 1
    }
  ],
  "judgeCount": 2,
  "updatedAt": "..."
}
```

Only `judged` participants receive an `average` and a `rank`. In `HIDDEN_POINTS` mode, `average` and `rank` are `null`, `pointsVisible` is false, and rows are ordered by name. In `PRIVATE` mode, anonymous requests get `401`, disallowed sessions get `403`. An unknown `groupId` returns `400`.

---

## Superadmin

### `GET /api/superadmin/backup`

Superadmin. Downloads a database backup with `Content-Disposition: attachment`. The route first tries the `pg_dump` binary (`PG_DUMP_PATH` or `pg_dump` on `PATH`) against `DIRECT_URL` (falling back to `DATABASE_URL`) using plain SQL for the `public` schema with `--no-owner --no-privileges --clean --if-exists`. On success it returns `application/sql` with `X-Backup-Format: pg_dump` and a `.sql` filename.

If `pg_dump` is unavailable or fails — for example in a Vercel serverless runtime, which does not ship PostgreSQL client binaries — the route falls back to a JSON snapshot of platform data: organizations, users (including password hashes), competitions, groups, questions, participants, judge assignments, scores, newsletter subscribers, email logs, live states, and CMS content, with `X-Backup-Format: json`. Ephemeral password-reset and email-verification tokens are omitted from the JSON snapshot.

### `POST /api/superadmin/backup/restore`

Superadmin. `multipart/form-data` with `file` (JSON snapshot or pg_dump plain SQL, maximum 25 MB) and `confirm=RESTORE`. Replaces all platform data, so the confirmation field is mandatory and invalid backups are rejected before deletion.

- **JSON snapshot:** validates format/version, table arrays, counts, and requires at least one `SUPERADMIN` account, then replaces all domain rows inside one Prisma transaction. Returns `{ ok, format: "json", fileName, restoredAt, counts }`.
- **SQL backup:** validates the pg_dump header and pipes the file into `psql` (`PSQL_PATH` or `psql` on `PATH`) with `--single-transaction` and `ON_ERROR_STOP=on` against `DIRECT_URL` (or `DATABASE_URL`). Returns `503` when `psql` is unavailable or the restore fails. Returns `{ ok, format: "pg_dump", fileName, restoredAt }`.

After restoring, the superadmin portal reloads and may require signing in again if the restored backup uses a different superadmin account.

### `GET /api/superadmin/organizations?q=...&active=...&page=...&pageSize=...`

Superadmin. Paginated organizations with admins, user counts, and competition counts. `q` searches organization name/email and admin display name/username/email. `active=true|false` filters status. Response: `{ items, total, page, pageSize, totalPages }`.

### `GET /api/superadmin/users?q=...&role=...&active=...&organizationId=...&page=...&pageSize=...`

Superadmin. Paginated platform users with organization summary. `q` searches display name, username, and email. `role` is `SUPERADMIN`, `ADMIN`, or `JUDGE`. Response: `{ items, total, page, pageSize, totalPages }`.

### `POST /api/superadmin/organizations`

Superadmin. Body:

```json
{
  "organizationName": "...",
  "organizationEmail": "...",
  "organizationPhone": "optional",
  "country": "optional",
  "city": "optional",
  "address": "optional",
  "displayName": "Admin name",
  "username": "optional",
  "password": "Password123"
}
```

Creates the organization and first admin in a transaction. Response `201`: `{ organization, admin: { id, username, displayName } }`.

### `PUT /api/superadmin/organizations/[id]`

Superadmin. Body `{ "isActive": false }`. Disabling increments `sessionVersion` for every user in the organization, revoking their sessions.

### `GET /api/superadmin/cms/[section]` and `PUT /api/superadmin/cms/[section]`

Superadmin. `section` is one of `sections`, `hero`, `cta`, `contact`, `milestones`, `stats`, `testimonials`, `team`, `gallery`, `partners`. GET returns `{ content }`; PUT replaces (or upserts the singleton for) that section. For `contact`:

```json
{
  "supportEmail": "support@example.org",
  "partnerEmail": "partners@example.org",
  "phone": "+257 ...",
  "linkedin": "https://...",
  "facebook": "https://...",
  "instagram": "https://...",
  "tiktok": "https://...",
  "twitter": "https://...",
  "youtube": "https://..."
}
```

Every field is optional; empty strings are stored as `null` and hidden by the landing footer.
