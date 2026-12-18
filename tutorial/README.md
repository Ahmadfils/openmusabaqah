# OpenMusabaqa User Tutorial & Media Kit

User-focused training materials for organizers, judges, stage hosts, participants and audiences, built from real screenshots of the running application with its demo data.

## User guides (PDF)

| File | Language | Pages |
| --- | --- | --- |
| `OpenMusabaqah-User-Guide-EN.pdf` | English | 14 |
| `OpenMusabaqah-User-Guide-FR.pdf` | Français | 14 |
| `OpenMusabaqah-User-Guide-SW.pdf` | Kiswahili | 14 |

Each guide follows the same visual process:

1. Create your organization
2. Sign in & meet your workspace
3. Groups & judge accounts
4. Questions & batches
5. Participants & public registration (birthday, country, passport photo)
6. Control the live stage
7. Run a live turn on stage
8. Judge console & scoring
9. Judge content & the Mushaf reader
10. Leaderboards & public pages
11. Competition-day checklist & quick reference

## Screenshots

- `screenshots/` — 20 real application screenshots captured from the local app using the default demo credentials.
- `images/guide/` — optimized JPEG versions embedded in the PDF guides.
- `images/` — decorative illustrations, cover art and marketing posters.

## Videos

- `videos/openmusabaqah-marketing-spot.mp4` — 15-second 16:9 marketing spot
- `videos/openmusabaqah-marketing-spot-vertical.mp4` — 10-second 9:16 social cut
- Module spots (see `videos/README.md`):
  - `openmusabaqah-module-organization.mp4`
  - `openmusabaqah-module-judges.mp4`
  - `openmusabaqah-module-participants.mp4`
  - `openmusabaqah-module-live-stage.mp4`
  - `openmusabaqah-module-leaderboards.mp4`

## Rebuilding the guides

Requirements: Node.js and a locally installed Chrome or Edge (set `CHROME_PATH` if needed).

```bash
node tutorial/source/optimize-guide-images.mjs
node tutorial/source/build-user-guides.mjs
```

Edit `tutorial/source/build-user-guides.mjs` to update wording in English, French or Kiswahili; the generated HTML sources are written beside it as `user-guide-en.html`, `user-guide-fr.html` and `user-guide-sw.html`.
