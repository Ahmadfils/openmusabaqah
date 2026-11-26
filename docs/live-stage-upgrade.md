# Live stage, judged participants, and list navigation

Implemented 2026-11-25. This document describes the operational flow introduced by the live/judging upgrade.

## 1. Goals

- One internal, staff-operated stage drives the turn: activate participant → show numbers → participant picks → judges see the passage → score → close.
- Admins share the judge console, can score, and can close a stalled turn.
- "Judged" is an explicit, reversible participant state.
- Leaderboards are per group.
- Admin and superadmin lists are searchable, filterable, and paginated.
- Reduce database and polling load.

## 2. Roles

| Surface | SUPERADMIN | ADMIN | JUDGE | Public |
| --- | --- | --- | --- | --- |
| `/live/[slug]` internal stage | yes | owning org | active assignment | no |
| `/judge` console | yes | owning org | active assignment | no |
| Activate participant / select batch | yes | yes | yes | no |
| Close stage & mark judged | yes | yes | no | no |
| Toggle judged / reopen (participants list) | — | yes | no | no |
| Per-group leaderboard | yes | yes | yes | per visibility |

An admin score is stored as a normal `JudgeScore` row with the admin's user id. It is included in the average but excluded from the all-judges completion count.

## 3. Turn state machine

```
inactive
  │  activate (approved, not judged, has group)
  ▼
waiting_batch
  │  participant taps a number on the stage (or staff assigns one)
  ▼
judging
  │  every active assigned judge has a current-attempt score
  │  OR an admin closes the stage
  ▼
completed
```

- New code never writes `batch_selected`; legacy rows are read as `judging`.
- `reset` returns to `inactive`. Activating another participant overwrites the stage.
- Closing marks the participant judged and marks the selected batch's questions `isUsed`.

## 4. Judged and reopened

`Participant.isJudged` is authoritative.

- Automatic completion and admin manual close set `isJudged = true` and `judgedAt`.
- The judged flag drives the leaderboard status and removes the participant from stage/selection lists.
- Reopening (`isJudged = false`):
  - sets `reopenedAt = now`,
  - clears `batchNumber`,
  - resets the live stage if the participant was active,
  - keeps historical `JudgeScore` rows.
- Progress and averages only use scores with `updatedAt >= reopenedAt` (or all scores when `reopenedAt` is null). This makes a new attempt clean without deleting history.

## 5. Passage display

`src/components/PassageViewer.tsx` renders the selected batch:

- a compact, sticky reference (pinned to the top of the scrolling panel) with the English/Arabic surah name centred between the `x/y in batch` label and the two batch arrows, then the batch badge and ayah range; difficulty and the numeric surah label are intentionally omitted to save vertical space;
- Arabic ayah text fetched from `https://quranapi.pages.dev/api/{surahNumber}.json`, cached per surah in memory;
- two independent navigation controls:
  - the **Reference** header's `<` / `>` icon buttons (also `←` / `→` when the panel is focused) cycle through the questions **of the current batch** and show the position as `x/y in batch`; selecting a question shows its surah and ayah range;
  - the footer **Previous surah** / **Next surah** buttons move by surah number (`56 → 57 → 58…`, `1 → 2`), regardless of which surahs the batch contains, display the target surah in full, and never change the batch;
  - surah text is fetched on demand per surah and cached, so browsing stays lazy and independent;
  - neither control mutates the batch, the other control's cursor, or the score inputs;
- graceful reference-only fallback when the external API fails.

The judge console shows the active participant's passage automatically as the workspace polls. Until a batch is chosen, the middle column shows a waiting state instead of defaulting to the first batch.

### Participant stage

The internal stage is a minimal projector screen:

- no active participant, or the current turn completed → clock icon with **Waiting Questions**, plus the organization (and group name while a participant is on stage);
- participant active and waiting → only the **unused** batch numbers;
- batch selected → the large selected batch number with **Waiting for N judge(s) to submit** until every assigned judge has a current score;
- no passage, score breakdown, average, progress bar, or public links.

Used batches are filtered out of the grid. The screen advances only when the judge console activates a participant, and returns to **Waiting Questions** automatically once the judges' submissions complete the turn (or when the stage is reset).

### Console layout

`/judge` uses three columns on large screens:

1. **Turn Control + Batches** (separate cards). Turn Control activates a participant, shows live progress, and holds the admin close action. Batches lists the group's numbers; tapping an unused batch starts judging (staff override) or opens its passage. Used batches and batches locked by an in-progress turn are disabled. The middle column shows the selected participant and batch.
2. **Passage** — `PassageViewer` shows the batch's first question with its reference and Arabic text. The Reference header arrows walk the current batch's questions; the footer Previous/Next surah buttons browse surah numbers independently, showing the full surah while the batch stays selected.
3. **Score Control** — a criteria table (one row per configured criterion), per-criterion calculated tiles, the total and average-percentage preview, notes, and submit/update. Inputs are disabled until a participant is selected.

Participants, search/filter controls, add/delete, and per-row batch assignment remain in a full-width card below the three columns. The legacy single-tenant "Add deduction row" action is intentionally not carried over: deductions and maxima are already defined by the competition's scoring criteria.

## 6. Per-group leaderboard

`buildLeaderboard(competitionId, { pointsVisible, groupId })`:

- loads the competition, groups, approved-participant counts, and active judge count in parallel;
- resolves one group: explicit `groupId`, else the first group with approved participants, else the first group, else `unassigned`;
- ranks only participants inside the selected group;
- exposes `groups`, `selectedGroupId`, and rows with `judged`, `groupId`, `groupName`, `rank`;
- `average` and `rank` are `null` for non-judged participants and in `HIDDEN_POINTS` mode.

The public page uses `GroupTabs` and fetches `?groupId=`. The landing preview shows the first populated group and labels it; it never merges groups.

## 7. List APIs

Shared helpers: `src/lib/list-query.ts` (`parsePagination`, `parseSearch`, `parseBooleanFilter`, `paged`) and UI (`ListToolbar`, `Pagination`).

| Endpoint | Search | Filters | Pagination |
| --- | --- | --- | --- |
| `GET /api/admin/participants` | `q` (name, identifier, code) | group, status, judged | yes |
| `GET /api/admin/judges` | `q` (name, username, email) | active, assigned/not assigned to a competition | yes |
| `GET /api/superadmin/organizations` | `q` (org and admin) | active | yes |
| `GET /api/superadmin/users` | `q` (name, username, email) | role, active, organization | yes |

Groups and questions are filtered client-side because they are small and grouped/batched; the question list also filters by batch number.

Enveloped responses: `{ items, total, page, pageSize, totalPages }`. Participants also return a `summary` (`pending`, `approved`, `rejected`, `judged`).

## 8. Performance

- Landing page `revalidate = 30` instead of `force-dynamic`.
- `usePolling` pauses hidden tabs and prevents overlapping requests (stage, judge console, admin live tab, leaderboard).
- Indexes: `Participant(competitionId,status)`, `Participant(competitionId,groupId,isJudged)`, `JudgeScore(participantId)`.
- Parallel queries in live payloads and leaderboard construction.
- Trimmed payloads: admin participant list drops criteria/notes; live payload only includes the active batch's questions.

## 9. Schema changes

Migration `20261125120000_live_judging_upgrade`:

- drop `Competition.publicLiveStage`;
- add `Participant.isJudged`, `judgedAt`, `reopenedAt`;
- add the new indexes;
- backfill `isJudged` for participants whose scores reached the active-judge count.

## 10. Files

- `src/lib/live.ts` — turn transitions.
- `src/lib/scoring.ts` — attempt-aware summaries.
- `src/lib/leaderboard.ts` — per-group boards.
- `src/lib/access.ts` — `hasCompetitionAccess`, `requireScoringAccess`.
- `src/app/api/live/route.ts` — explicit actions.
- `src/app/live/[slug]/page.tsx` + `LiveStage.tsx` — staff-only stage.
- `src/components/PassageViewer.tsx` — Quran passage.
- `src/app/judge/*` — shared judge/admin console.
- `src/app/admin/tabs/*` — list controls and judged toggle.
- `src/app/superadmin/SuperAdminConsole.tsx` — organizations/users lists.
- `src/components/admin/ListToolbar.tsx`, `Pagination.tsx`; `src/hooks/usePolling.ts`, `useDebouncedValue.ts`.

## 11. Verification checklist

1. Activate an approved, unjudged participant → the internal stage shows batch numbers.
2. Tap a number → state `judging`; judge consoles show the passage with Arabic text and working previous/next.
3. Two judges submit → participant judged, stage `completed`, batch used, leaderboard rank appears inside the group.
4. Admin scores → average includes it; progress still counts only judges.
5. Admin closes a stalled stage → participant judged.
6. Reopen from the participants list → participant selectable again; old scores excluded.
7. Signed-out `/live/<slug>` redirects to login; no public live buttons anywhere.
8. Group tabs switch boards and ranks restart per group.
9. Lists: debounced search, filters, pagination, and page reset behave correctly.
10. Hidden tab stops polling; landing serves a 30-second revalidated page.

## 12. Follow-up UI batch (2026-11-25)

- **Group tabs wrap** — the public leaderboard tab list uses `flex-wrap`; groups flow onto extra rows instead of scrolling horizontally.
- **Searchable selects everywhere** — `src/components/SearchableSelect.tsx` replaces native selects in admin, judge, superadmin, and CMS forms. It renders a portalled popover with a search box and keyboard navigation, and emits a native-like change event so handlers keep using `event.target.value`. Width utilities still control the trigger (e.g. `admin-input w-48`).
- **Participant level instead of batch input** — the admin and judge add/edit participant forms no longer ask for a batch. They offer an optional **Level** select populated by `useSurahs` (all 114 surahs, cached in memory) and persist `surahNumber`/`surahName`. The participant list renders `Level <name>`. Batch assignment remains a stage/list action.
- **CMS contact & social** — Superadmin → Landing page CMS → Contact & social edits `CmsContact` (`supportEmail`, `partnerEmail`, `phone`, and six social URLs). The public footer shows the email addresses as `mailto:` links, the phone as `tel:`, and only the social icons that have URLs.
- **Participant exports** — `GET /api/admin/participants/export` returns every row matching the current `groupId`/`status`/`judged`/`q` filters. The Participants toolbar downloads Excel (`xlsx`) or PDF (`jsPDF` + `autoTable`) client-side. PDF layout: platform icon + organization name in the header, the selected group name (or `All groups`) as the title, columns ID (registration code), Name, Phone, City, Age, Chosen group, and a footer with `OpenMusabaqa` and `Page X of Y`.

## 13. Public stage access with a code (2026-11-26)

- `Competition.publicLiveStage` (default `false`) controls whether public competition cards render a **Live stage** button. `Competition.liveStageCode` stores a 6-character alphanumeric code (ambiguous `0/O`, `1/I` excluded).
- Enabling the flag in **Setup** auto-generates the code if none exists. **Live stage → Public stage access** shows the code with copy and **Regenerate**; regenerating invalidates previously issued viewer cookies.
- Anonymous visitors to `/live/[slug]` see a code form (`LiveAccessGate`). `POST /api/live/access` validates the code (rate-limited: 8 attempts / 10 minutes per IP + slug) and sets an http-only, 12-hour `om_live_<competitionId>` cookie signed with `AUTH_SECRET`.
- Code holders can call `GET /api/live` and see the stage **read-only** (`canControl = false`): batch tiles render as non-interactive numbers. All POST actions still require a staff session with competition access.
- Staff sessions skip the gate. Disabling `publicLiveStage` hides the public button and invalidates code access.
- Public competition APIs expose only `publicLiveStage`; the code is never returned publicly.

## 14. Questions backup exports and passage navigation (2026-11-26)

- **Questions exports** — the Questions tab header adds **Excel** and **PDF** buttons that export the *selected group's* questions client-side (independent of the on-screen search/batch filter), grouped by batch. Both load their libraries dynamically (`xlsx-js-style`, `jspdf`) so they stay out of the initial bundle.
  - Excel: merged header (organization, title, generated timestamp), a teal column header (`Batch`, `Surah`, `Surah #`, `Start ayah`, `End ayah`, `Difficulty`, `Status`), then one bordered block per batch with a gold merged `Batch #N — X questions` header row.
  - PDF: A4 portrait, two columns × five rows = ten batches per page, with multiple pages as needed. Each rounded block has a bordered frame, `Batch #N` header with a question count, and wrapped `Surah · start–end · difficulty` lines (overflow shows `+N more (see Excel export)`). The page header carries the platform icon, organization, title, group/count/timestamp; the footer shows `OpenMusabaqa` and `Page X of Y`.
  - Filenames use `questions-<slugified-group>.xlsx|pdf` via the shared `src/lib/export-client.ts` helpers (also used by participant exports).
- **Passage navigation** — `PassageViewer` shows the batch's first question on open. The Reference header's `<` / `>` icon buttons (and keyboard `←`/`→`) cycle only through the current batch's questions and display `x/y in batch` with that question's surah and ayah range. The footer **Previous surah** / **Next surah** buttons move by surah number (e.g. Al-Waaqia 56 → Al-Hadeed 57), render the whole target surah, keep the batch unchanged, and fetch text lazily per surah. A **Back to question** action leaves browse mode; neither control changes the other or any score input.
