# Product Flows

## 1. Organization onboarding

**Actor:** new organization admin

1. Visitor opens `/signup`.
2. Form collects organization name, email, phone, country, city, address, admin display name, username (optional), password, and confirmation.
3. `POST /api/auth/register-organization`:
   - validates fields and password policy,
   - ensures organization email and username are unique,
   - creates the organization and its `ADMIN` user in one transaction,
   - starts a session and returns `redirectTo: /admin`.
4. The admin lands in the dashboard with no competitions and is prompted to create one.

**Superadmin alternative:** `/superadmin` can create an organization with its first admin using `POST /api/superadmin/organizations`. This does not sign the superadmin out or create a session for the new admin.

## 2. Competition setup

**Actor:** organization admin (`/admin`)

1. **Create competition** — name, optional slug and description. A unique slug is generated if omitted. Default scoring criteria are Tajweed 30/30 and Memorization 70/70, `FIXED` mode, `PUBLIC` leaderboard, registration disabled.
2. **Setup tab** — edit name, slug, description, status (`DRAFT`/`ACTIVE`/`COMPLETED`/`ARCHIVED`), leaderboard visibility, public registration and registration-open switches, points mode, theme color, logo URL, and scoring criteria.
   - `FIXED`: each criterion has a maximum; the total maximum is the sum.
   - `PERCENT`: each criterion has a weight; totals are normalized to 100.
   - Criteria keys must be lowercase `[a-z0-9_]`, labels are required, caps/weights positive.
3. **Groups tab** — create groups (unique name per competition) with optional description. A group with participants or questions cannot be deleted.
4. **Questions tab** — select a group, then add ayah ranges with batch number, difficulty, surah (loaded from `quranapi.pages.dev`, with a manual fallback), and start/end ayah. Rows sharing a batch number form one batch. Batches show Used/Available. The header **Excel** / **PDF** buttons export every question of the selected group, grouped into bordered batch blocks (PDF: ten batches per A4 page in two columns), independent of the on-screen search/filter.
5. **Judges tab** — create judges (see flow 3) and assign them to the current competition.
6. **Participants tab** — search/filter/paginate participants, add them directly (name, identifier, birthday in DD/MM/YYYY, country, city, phone, optional passport photo, group, optional **Level** surah, status), approve/reject public registrations, edit, delete, toggle **judged** (reopening a participant starts a new attempt), and export the filtered list to Excel or PDF. Batch assignment stays on the stage/participant row, not in the registration form.
7. **Live stage tab** — set the active participant, watch judge progress, close the stage manually, reset it, and open the internal stage. All links are staff-only.

All dropdowns are `SearchableSelect`s: they keep the native `<option>` values but open a popover with a search box, keyboard navigation, and a select-like `onChange` event. The group tabs on the leaderboard wrap onto multiple lines instead of scrolling horizontally.

Changes to visibility, points mode, and criteria apply immediately. Scores already stored keep their stored `points`; changing criteria does not retroactively recalculate them.

## 3. Judge management

**Actor:** organization admin

### Create

1. Admin opens **Judges**, enters display name and optionally username, password, email, phone, and "assign to this competition".
2. If username is omitted, one is derived from email/display name and made unique.
3. If password is omitted, a 14-character password is generated.
4. The response includes the username and `generatedPassword`; the UI shows a credentials card to copy. The generated password is shown **once**.

### Reset password

1. Admin clicks **Reset password** on a judge.
2. Leaving the field blank generates a new password; entering a value uses it (password policy applies).
3. The server returns the new generated password (if generated) and increments `sessionVersion`, signing the judge out everywhere.

### Disable / enable

- Disabling sets `isActive = false` and increments `sessionVersion`; the judge is signed out and cannot log in.
- A disabled judge is excluded from `activeJudgeCount`, so turn completion uses only active judges.
- Assignments remain in place and become effective again when re-enabled.

### Assign / unassign

- Assigning creates or reactivates `JudgeAssignment`.
- Unassigning deletes the assignment. The judge immediately loses access and stops counting toward completion for future turns. Existing scores remain.

## 4. Public registration

**Actor:** public participant

1. Admin enables `publicRegistration` and `registrationOpen`.
2. Visitor opens `/results`, selects **Register**, or navigates directly to `/register/[slug]`.
3. Form requires name, birthday (DD/MM/YYYY), country (searchable select, defaults to Burundi), city, one desired group (searchable select), and optional phone, passport photo and Level (surah).
4. `POST /api/public/competitions/[slug]/register` re-checks organization activity, registration flags, competition status, and that desired groups belong to the competition.
5. A `PENDING` participant is created with source `PUBLIC_FORM`, a unique `OM-XXXXXXXX` reference code, the desired group, and the optional `surahNumber`/`surahName` level. The chosen group is stored as the provisional `groupId`.
6. The page displays the reference code with a copy button.
7. Admin reviews the participant in the **Participants** tab:
   - **Approve** sets `APPROVED`; the participant becomes eligible for scoring and leaderboards.
   - **Reject** sets `REJECTED`; the participant disappears from leaderboards and cannot be scored.
   - Editing can correct group, level (optional surah), and contact details.

Public-form participants are not auto-assigned a batch; admin/judge assigns one before the turn.

## 5. Running a turn (internal live stage)

**Actors:** admin or assigned judge operating the venue screen; public viewers with the stage code (read-only)

1. **Activate participant** — an admin or assigned judge selects an approved, not-yet-judged participant with a group and hits **Set active**. The API sets `currentParticipantId`, `currentGroupId`, and `status = waiting_batch`.
2. **Stage numbers** — `/live/[slug]` polls the internal `/api/live` every 3 s. While `waiting_batch`, it shows every unused batch number for the participant's group. Staff see tappable tiles; code-authenticated viewers see the same tiles read-only.
3. **Participant picks** — the participant taps a number on the staff venue screen (public viewers cannot select). The API validates that the turn is waiting, the batch exists, and it is unused, then sets `participant.batchNumber`, `currentBatchNumber`, and `status = judging`. Staff can also assign a batch from the admin/judge console as an override.
4. **Passage** — judge consoles poll every 4 s. When the batch is selected, they automatically show the batch's first question (batch, surah, ayah range) with Arabic text. The Reference header's `<` / `>` arrows (or `←`/`→`) move only between the current batch's questions (`x/y in batch`) and show that question's reference. The footer **Previous surah** / **Next surah** buttons move by surah number (e.g. 56 → 57 → 58) independently of the batch, display the whole target surah, and keep the batch unchanged. Surah text is fetched lazily per surah and cached; neither control changes scores.
5. **Scoring** — see flow 6.
6. **Completion** — when the last active assigned judge submits, the API:
   - sets `participant.isJudged = true`,
   - marks all questions in the participant's group/batch `isUsed = true`,
   - sets the live state to `completed` if this participant is still active,
   - returns `completedNow: true` and the final average.
   An admin can close a stalled turn manually; this marks the participant judged even if some judges did not submit. On completion the internal stage returns to the **Waiting Questions** screen until staff activate the next participant.
7. **Next participant** — staff activate the next participant; the live state is overwritten. **Reset stage** clears the active participant and batch and returns to `inactive`.

### Public stage access

- Admins enable **Public live stage button** in **Setup**. Enabling generates a 6-character code (ambiguous characters removed); the code is shown in **Live stage → Public stage access** with copy and **Regenerate** actions.
- When enabled, public competition cards (`/results`, landing, leaderboard header) show a **Live stage** button. `/live/[slug]` then asks for the code, sets a signed 12-hour http-only cookie, and reloads the stage in read-only mode.
- Disabling the toggle hides the public button and invalidates code access; regenerating the code invalidates every previously issued cookie.
- Staff sessions to `/live/[slug]` skip the gate and keep full control.

Admins can reopen a judged participant from the participants list. Reopening clears their batch and sets `reopenedAt`, so earlier scores are kept but excluded from the new attempt and the participant returns to every selection list.

Judges can delete participants; deleting the active participant clears the live state. Deleting a participant also deletes their scores.

## 6. Independent scoring (judges and admins)

**Actors:** assigned judge or organization admin (`/judge`)

1. The user selects a competition (assigned to a judge, or any non-archived competition in the org for an admin) and optional group.
2. The console polls `GET /api/judge/workspace` every 4 s and shows:
   - participants (non-rejected) with group, batch, judged state, submission count, completion, and the caller's own score,
   - the active participant's passage with Arabic text and previous/next navigation,
   - active judges and the live state,
   - batches for each group.
3. The user chooses a participant and enters one value per configured criterion. A live total is shown for convenience; the server recalculates it.
4. On submit, `POST /api/judge/score`:
   - verifies scoring access (active assignment, owning-org admin, or superadmin) and participant eligibility,
   - validates values against criteria and points mode,
   - upserts the caller's `JudgeScore`,
   - counts current-attempt judge-role scores against active judges,
   - marks the participant judged, the batch used, and the turn completed when every judge has submitted,
   - returns `{ score, progress, completedNow, judged, maxPoints, average }`.
5. Admin scores are official and included in the average but do not count toward the all-judges threshold. An admin can always **Close stage & mark judged** to finish a stalled turn.
6. Resubmitting updates only that user's row. After completion, resubmission is still allowed and updates the average; the batch remains used and the live state remains `completed`.
7. Users never see other users' points, notes, or criteria breakdowns. After completion, the aggregate average is returned to staff surfaces.
8. A judged participant cannot be activated again until an admin reopens them. Reopening creates a new attempt; old scores are excluded from progress and the average.

### Judge participant management

Judges with an active assignment can:

- add participants to the competition (created `APPROVED`, source `ADMIN`),
- edit contact/group/batch fields (status cannot be changed),
- delete participants,
- assign batches inline in the participant list.

Judges cannot create groups, questions, competitions, or judge accounts.

## 7. Leaderboard (per group)

**Actor:** public viewer or staff

1. `/results` lists non-archived competitions from active organizations. Competition cards no longer link to the internal live stage.
2. `/leaderboard/[slug]` fetches the selected group's leaderboard immediately and every 5 s. Group tabs switch boards; ranks restart at 1 inside each group and groups are never combined. An **Unassigned** tab appears only when approved participants have no group.
3. Behavior depends on visibility:
   - `PUBLIC` — ranked judged participants with averages.
   - `HIDDEN_POINTS` — participants sorted by name; shows Judged / In progress / Not yet, no rank or points.
   - `PRIVATE` — anonymous visitors get a sign-in prompt; staff with access see the normal ranked board.

Only `APPROVED` participants appear. `judged` is the authoritative flag (set automatically or by an admin). Participants with no scores appear as **Not yet**; non-judged participants have no average and no rank. The landing page preview shows the competition's first populated group and labels it.

## 8. Organization suspension (superadmin)

1. Superadmin opens `/superadmin`.
2. **Disable** sets `isActive = false` and increments `sessionVersion` for every user in the organization.
3. Public competition endpoints treat the organization as inactive (`404`); its users are signed out on their next request.
4. **Enable** restores access; users must sign in again.

## 9. Judge client experience limits

- The judge console lists only competitions with an active assignment that are not archived.
- If no competition is assigned, the console shows an empty state.
- Judges have no admin navigation; only the competition/group selectors, turn control, participant tools, and scoring form.
