# Mushaf Reader

The judge console can open the authentic 604-page Madinah Mushaf as a full-screen reader. Judges reach it from a batch passage ("Mushaf" button) and land directly on the page containing the assigned ayah, with the question context kept visible. Access is authenticated; images are never exposed anonymously.

The reader is **image-based** (the printed Mushaf pages), not a re-typeset Arabic text view. Pages are acquired progressively, verified, cached in IndexedDB for offline reading, and mirrored into a private Supabase Storage bucket.

## Scope decisions

| Decision | Choice |
| --- | --- |
| Metadata | AlQuran Cloud `/meta`, used **only at generation time** to build the committed manifest |
| Runtime Quran API | None. Navigation is served from the committed manifest |
| Quran Foundation | Removed from scope (evaluated, does not serve 604 full-page images) |
| Image edition | KFGQPC-derived Madinah set, pinned commit `cca352724b9f29e326e077ce142172ddd9006368` |
| Renditions | Ink WebP (default, high-res 1080×1440 ink on parchment) and compact PNG, selected at manifest-generation time |
| Navigation | Horizontal scroll-snap carousel; no previous/next page buttons |
| Bookmarks / notes / search | Not implemented (by product decision) |
| Progress | Local IndexedDB only; no schema change |
| Storage | Private Supabase Storage bucket, server-only service key |

## Provider and licensing rationale

### Metadata: AlQuran Cloud

`https://api.alquran.cloud/v1/meta` is keyless and returns the 114 surahs, 604 page-start ayahs, 30 juz starts, 240 hizb-quarter starts, and 6236 total ayahs. `scripts/mushaf-manifest.mjs` consumes it once and commits the derived manifest. The application never calls AlQuran Cloud at runtime, so navigation keeps working if the API is unavailable.

### Page images: KFGQPC-derived set

- Packaging: `Miftah-Fentaw/Quran-Images` (MIT), pinned to the commit in `src/lib/mushaf/editions.ts`.
- Origin chain: `GovarJabbar/Quran-PNG` → generated from `quran/quran.com-images` using KFGQPC fonts/pages.
- Primary host: jsDelivr at the pinned commit.
- Fallback host: `raw.githubusercontent.com` at the same commit. **The fallback is a byte-identical mirror, never a different rendition.**
- PNG files are unpadded (`png/7.png`). WebP files are three-digit, 1-based (`webp/007.webp`). `webp/000.webp` is a decorative plate and is never treated as page 1.
- **Rendering**: the high-res ink WebP pages are drawn on a parchment background with a gold double frame, so ayahs stay crisp at any screen size. The compact PNG set remains available as a lower-bandwidth edition.
- `GovarJabbar/Quran-PNG` (`2600×4206`) is a different rendition and is deliberately not used as an automatic fallback. Using it would change page geometry and violate the no-mixed-editions rule.

**Licensing caveat.** The packaging repository is MIT-licensed, but KFGQPC retains rights to the printed Mushaf pages and fonts; that licence does not grant redistribution rights. Attribute the source, do not modify or resell the pages, and obtain legal confirmation before commercial use. Attribution is stored in the generated manifest and shown in this document.

## Architecture

```mermaid
flowchart LR
    Q[Assigned question<br/>surah + ayah] --> J[Judge console<br/>Mushaf button]
    J --> R[MushafReader overlay]
    R --> C[PageCarousel<br/>604 snap slides]
    C --> H[useMushafPage<br/>only active ±2 mounted]
    H --> I[(IndexedDB cache)]
    H -->|cache miss| A[GET /api/mushaf/pages/:page]
    A --> G{requireUser +<br/>MUSHAF_ENABLED}
    G --> S[(Private Supabase<br/>Storage bucket)]
    G --> P1[jsDelivr pinned commit]
    G --> P2[GitHub raw pinned commit]
    S --> V[Validate format +<br/>exact dimensions + sha256]
    P1 --> V
    P2 --> V
    V --> A
    A --> H
```

The manifest (`src/lib/mushaf/data/active.generated.ts`, ~230 KB) is imported only by `MushafReader`, which is dynamically imported when the reader opens. It is not part of the judge console's initial bundle.

## Page acquisition workflow

```mermaid
flowchart TD
    Start[Request page N] --> CheckEnabled{MUSHAF_ENABLED?}
    CheckEnabled -- no --> E404[404]
    CheckEnabled -- yes --> Auth{Session valid?}
    Auth -- no --> E401[401]
    Auth -- yes --> Store[Read Storage object<br/>edition/version/format/pNNN]
    Store --> StoreOK{Valid bytes + sha256?}
    StoreOK -- yes --> Serve[200 from storage]
    StoreOK -- no or missing --> Providers[Try primary provider]
    Providers --> POk{HTTP 200 + valid image +<br/>exact dimensions + sha256?}
    POk -- yes --> Upload[Upload to Storage<br/>x-upsert:false]
    Upload --> ServeP[200 from provider<br/>degraded flag if upload failed]
    POk -- no, retries exhausted --> Fallback[Try fallback mirror]
    Fallback --> FOk{Valid?}
    FOk -- yes --> Upload
    FOk -- no --> E502[502<br/>client keeps cached page if any]
```

Rules enforced in `src/lib/mushaf/acquire.ts` and `src/lib/mushaf/client/page-source.ts`:

- **Never display an unverified page.** Format, exact width/height, byte length, and SHA-256 must match the committed manifest/checksums (checksum verification can be disabled with `MUSHAF_VERIFY_CHECKSUM=false`, dimensions are always enforced).
- **Never overwrite verified objects.** Storage writes use `x-upsert: false`; an existing object is treated as success. Overwrite is possible only when `MUSHAF_ALLOW_REPAIR=true` and the stored object failed validation.
- **Never mix editions.** Edition id, pinned version, and format are part of the cache key, Storage path, response headers, and validation. A mismatch is rejected client-side.
- **Bound retries and timeouts.** Two providers × three attempts, jittered backoff, 8 s provider timeout, 6 s Storage read, 10 s Storage write, and a per-provider circuit breaker (3 failures → 30 s cooldown).
- **Deduplicate in-flight work.** Concurrent requests for the same page in one server instance share a single acquisition promise. Storage immutability makes cross-instance duplication harmless.

## Storage organization

Bucket: `mushaf` (private), created by `supabase/mushaf-storage.sql` or `npm run mushaf:storage-setup`.

```
mushaf/
  madinah-ink/
    cca352724b9f29e326e077ce142172ddd9006368/
      webp/
        p001.webp
        p002.webp
        ...
        p604.webp
```

The path is `storageObjectPath(edition, version, format, page)` from `src/lib/mushaf/keys.ts`. Bumping the committed image version creates a new prefix and cleanly invalidates both Storage and browser caches.

### Policies

- The bucket is **private** (`public = false`).
- **No `storage.objects` policies are added.** Only the server uses `SUPABASE_SECRET_KEY`; the browser never receives Storage URLs or keys.
- Page responses use `Cache-Control: private, max-age=31536000, immutable` and the session cookie is required on every request.
- The service worker is configured with `NetworkOnly` for `/api/mushaf/*` so authenticated image responses never enter the Workbox cache. IndexedDB is the only offline image store.

## IndexedDB and offline behavior

Database `openmusabaqah-mushaf`, version 1:

| Store | Key | Contents |
| --- | --- | --- |
| `pages` | `edition@version:format:pNNN` | Blob, page number, edition/version/format, size, `lastAccess`, `pinned` |
| `meta` | arbitrary key | Reading progress per edition (`progress:<edition>`) |

- Visiting a page stores it automatically. Manual downloads pin pages so LRU eviction never removes them.
- The budget is 120 MiB. On overflow, least-recently-used **unpinned** entries are evicted down to 80% of the budget (60% after a quota failure). The active page and its immediate neighbours are always protected.
- `navigator.storage.persist()` is requested when the download panel opens.
- When offline, cached pages render normally; an uncached page shows a clear "Page not cached" state with a retry action. The reader never silently substitutes another page.
- The full 604-page set is never downloaded automatically.

## Reader UX

```mermaid
flowchart TB
    Toolbar[Toolbar: page indicator, jump, download,<br/>zoom, fullscreen, close]
    Banner[Question context banner<br/>Batch · Surah · ayah · Back to question]
    Carousel[Horizontal scroll-snap carousel<br/>604 lightweight slides]
    Window[Images mounted only for active page ±2]
    Toolbar --> Banner --> Carousel --> Window
```

- **Carousel**: CSS scroll-snap (`snap-x snap-mandatory`), one full-width slide per page. Touch, trackpad, and wheel scrolling are the page-turn mechanism.
- **Active page** is computed from `scrollLeft` (`pageFromScroll`), mapped back with `scrollOffsetForPage`. Jumps call `scrollToPage`; the target window mounts immediately while the scroll animates.
- **Keyboard**: `ArrowRight`/`PageDown` → next page, `ArrowLeft`/`PageUp` → previous, `Escape` closes when not in native fullscreen. Arrow keys are ignored inside form fields.
- **Jump panel**: page (1–604), 114 surahs, 30 juz, 60 hizb, each resolving to its manifest start page.
- **Zoom**: 75%–300%, persisted in `localStorage`; the slide becomes scrollable above 100%.
- **Fullscreen**: native Fullscreen API with a toolbar toggle.
- **Question context**: opening from a passage resolves `pageForAyah(surah, ayah)` and shows "Batch #N · Surah · ayah range" with "Back to question".
- **Score beside the page**: the reader toolbar opens a score sheet containing the active participant, batch, criteria, notes and submit/reset actions, so judges can score while looking at the Mushaf. On mobile it slides over the page; on desktop it docks to the right.
- No verse highlighting, annotations, bookmarks, notes, or verse/surah search.
- Optional page-audio playback is not implemented in this iteration.
- Reading progress stays on the device; there is no server-side sync or account-level history.

## HTTP API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/mushaf/pages/{page}` | Verified page image bytes (1–604) |
| `GET` | `/api/mushaf/health` | Edition, counts, provider order, Storage/checksum configuration |

Page responses include:

| Header | Meaning |
| --- | --- |
| `X-Mushaf-Page` | Requested page |
| `X-Mushaf-Edition` / `-Version` / `-Format` | Edition identity |
| `X-Mushaf-Source` | `storage`, `jsdelivr`, or `raw-github` |
| `X-Mushaf-Storage` | `hit`, `stored`, `exists`, `degraded`, `disabled`, `invalid` |
| `X-Mushaf-Sha256` | Verified digest (also used as `ETag`) |

Both routes return 404 when `MUSHAF_ENABLED=false` and 401 without a valid session.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `MUSHAF_ENABLED` | `true` | Hides the UI and returns 404 from the API when `false` |
| `MUSHAF_STORAGE_BUCKET` | `mushaf` | Private Storage bucket |
| `MUSHAF_IMAGE_PRIMARY` | `jsdelivr` | Primary host mirror |
| `MUSHAF_IMAGE_FALLBACK` | `raw-github` | Byte-identical fallback mirror |
| `MUSHAF_VERIFY_CHECKSUM` | `true` | Verify SHA-256 before serving/caching |
| `MUSHAF_ALLOW_REPAIR` | `false` | Allow overwriting a corrupt Storage object |
| `NEXT_PUBLIC_SUPABASE_URL` | — | Supabase project URL (existing) |
| `SUPABASE_SECRET_KEY` | — | Server-only Storage access (existing) |

The edition itself is **not** an environment toggle: it is generated into the manifest. Changing the edition or image commit requires regenerating the manifest and redeploying.

## Generation and operations

```bash
# Regenerate the manifest + checksums for an edition (downloads all 604 pages)
npm run mushaf:manifest -- --edition madinah-ink

# Verify structure, anchors and checksums; optionally re-download samples
npm run mushaf:verify
npm run mushaf:verify -- --remote

# Create the private bucket (or apply supabase/mushaf-storage.sql manually)
npm run mushaf:storage-setup

# Prewarm Storage (existing objects are skipped, never overwritten)
npm run mushaf:prewarm -- --from 1 --to 604 --concurrency 4
npm run mushaf:verify -- --storage
```

The generator asserts 604 pages, 114 surahs, 30 juz, 240 quarters, 6236 ayahs, contiguous page ranges, and the standard anchors (`1:1–1:7`, `2:1–2:5`, `112:1–114:6`). It also confirms the fallback mirror serves identical bytes for sample pages.

## Deployment

1. Commit the generated manifest/checksums (already required for the build).
2. Apply `supabase/mushaf-storage.sql` (private bucket; no object policies).
3. Set `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SECRET_KEY` in the server environment. Never expose the secret to the browser.
4. Set `MUSHAF_ENABLED=true` and deploy.
5. Optionally run `npm run mushaf:prewarm` to seed Storage; otherwise pages populate on first read.
6. Verify `npm run mushaf:verify -- --remote --storage` and open a judge passage.

## Testing

| Test | Coverage |
| --- | --- |
| `tests/mushaf-manifest-integrity.test.mjs` | 604 contiguous pages, 6236 ayahs, checksums, anchors, surah/juz/hizb indexes |
| `tests/mushaf-keys.test.mjs` | Key/path formatting and parsing, content types |
| `tests/mushaf-navigation.test.mjs` | Page boundaries, binary search, surah/juz/hizb starts, ranges, clamping |
| `tests/mushaf-image-signature.test.mjs` | PNG/WebP detection, dimensions, truncation, format/dimension/byte rejection |
| `tests/mushaf-carousel.test.mjs` | Scroll → page math, inverse offsets, ±2 window, keyboard direction |
| `tests/mushaf-cache-policy.test.mjs` | LRU eviction, pinned/protected keys, usage totals, memory adapter |

Manual browser checklist:

- Open a batch question → "Mushaf" → correct page and context banner.
- Open the score sheet from the reader toolbar; submit and update a score without leaving the Mushaf.
- Scroll horizontally; images appear before they enter the viewport; arrow keys move one page.
- The page renders on a parchment background with a gold frame and stays crisp while zooming.
- Jump by page, surah, juz, and hizb.
- Zoom and fullscreen; close restores the console.
- First uncached page shows a spinner, then the image; a second visit works offline.
- Offline with an uncached page shows "Page not cached", never a wrong page.
- DevTools → Cache Storage contains no `/api/mushaf/` entries.
- Existing scoring, polling, and realtime behavior are unchanged while the reader is closed.

## Failure modes

| Situation | Behavior |
| --- | --- |
| Storage unconfigured or down | Providers serve; response flags `storage=degraded`/`disabled` |
| Primary provider fails | Fallback mirror is tried automatically |
| Both providers fail | 502; the page shows its IndexedDB copy if one exists |
| Stored object corrupt | Treated as a miss; provider bytes are served; repair only with explicit flag |
| Wrong edition/dimensions/checksum | Rejected; never rendered |
| Browser quota exhausted | LRU eviction, then a clear cache-write warning; pinned pages survive |
| Session expired | 401 with a sign-in message |
| Service worker | `/api/mushaf/*` is `NetworkOnly`; no private image caching |

## Rollback

Set `MUSHAF_ENABLED=false` and redeploy: the UI button disappears and both API routes return 404. No migration to undo; Storage objects and IndexedDB entries remain inert and can be deleted independently.
