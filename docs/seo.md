# SEO and indexing

## What the app exposes

| Surface | Where | Behaviour |
| --- | --- | --- |
| Global metadata | `src/app/layout.tsx` | `metadataBase`, title template, description, keywords, Open Graph and Twitter cards, icons, manifest, JSON-LD (`WebSite` + `Organization`) |
| Home page | `src/app/page.tsx` | `canonical: "/"` only; OG/Twitter inherited from the root layout |
| `/results` | `src/app/results/layout.tsx` | Title, description, canonical `/results`, OG/Twitter image |
| `/signup` | `src/app/signup/layout.tsx` | Title, description, canonical `/signup`, OG/Twitter image |
| `/leaderboard/[slug]` | `src/app/leaderboard/[slug]/layout.tsx` | Competition-aware title/description, canonical, logo-or-default OG image; `noindex` when the board is `PRIVATE` |
| `/register/[slug]` | `src/app/register/[slug]/layout.tsx` | Competition-aware title/description, canonical, OG image |
| `/live/[slug]` | `src/app/live/[slug]/page.tsx` | Title/description + `noindex` (code-gated surface) |
| Admin/judge/superadmin | Middleware role gates | Excluded in `robots.txt` and never linked publicly |

`src/lib/site.ts` resolves the canonical origin once:

1. `NEXT_PUBLIC_SITE_URL`
2. `NEXT_PUBLIC_APP_URL`
3. `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` (automatic on Vercel)
4. Fallback: `https://openmusabaqa.vercel.app`

In production, values pointing to `localhost` or `127.0.0.1` are ignored so a local `.env` cannot poison deployed metadata/canonicals.

## Critical fix: canonical URLs

The root layout previously declared `alternates.canonical = "/"`. Metadata inherits, so **every** page advertised `https://<host>/` as its canonical URL, telling Google that `/results`, `/leaderboard/*`, `/register/*` etc. were duplicates of the home page. That global canonical was removed; each indexable route now declares its own canonical, and the home page keeps `/`.

## Critical fix: streamed metadata

Next.js streams `generateMetadata` results for dynamic (DB-driven) routes, appending the title/description/OG tags at the end of the body and moving them into `<head>` with an inline React script. Crawlers and social scrapers that read raw HTML therefore saw **no title, description or OG image** on `/leaderboard/*` and `/register/*`. `next.config.js` now sets `htmlLimitedBots: /.*/`, which makes metadata blocking for every user agent, so the tags are present in the initial `<head>`.

## robots.txt and sitemap.xml

- `src/app/robots.ts` allows the public site and disallows `/admin`, `/superadmin`, `/judge`, `/live`, `/api/`, `/unsubscribe`, `/reset-password`, `/verify-email`; it points at the sitemap.
- `src/app/sitemap.ts` contains `/`, `/results`, `/signup`, and — from the database — each public competition's leaderboard plus its open registration page. A DB outage degrades to the static entries instead of breaking the sitemap.

## Google Search Console (required for indexing)

Deploying correct tags does not submit anything to Google. To get indexed:

1. Confirm the production URL returns `200` (see the check below).
2. Open [Google Search Console](https://search.google.com/search-console) and add the domain or URL-prefix property.
3. Verify ownership. The app reads `GOOGLE_SITE_VERIFICATION` and emits `<meta name="google-site-verification" ...>` when it is set — add the token in Vercel → Environment Variables and redeploy. (The HTML-file method also works.)
4. Submit `https://<host>/sitemap.xml` under **Sitemaps**.
5. Use **URL Inspection → Request indexing** for the home page and `/results`.
6. Check **Pages** after a few days for “Discovered – currently not indexed”, “Crawled – currently not indexed”, or “Duplicate, Google chose a different canonical”.
7. Search `site:openmusabaqa.vercel.app` to see what Google currently knows about.

Indexing usually takes days to weeks; new deployments on `*.vercel.app` also compete with any custom-domain history.

## Verification checklist

```bash
curl -sI https://openmusabaqa.vercel.app/robots.txt        # 200, text/plain
curl -s  https://openmusabaqa.vercel.app/sitemap.xml       # 200, contains /results and competition URLs
curl -s  https://openmusabaqa.vercel.app/ | grep -E 'canonical|og:image|og:title|description'
curl -s  https://openmusabaqa.vercel.app/results | grep -E 'canonical|og:title'
```

Then:

- [Facebook Sharing Debugger](https://developers.facebook.com/tools/debug/) — OG image/title.
- [LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) and X card validator — previews.
- [Rich Results Test](https://search.google.com/test/rich-results) — JSON-LD `WebSite`/`Organization`.
- Lighthouse → SEO — should score 100 on `/` and `/results`.

## 2026-11-26 audit note

At audit time `https://openmusabaqa.vercel.app/` returned Vercel `404 DEPLOYMENT_NOT_FOUND` (and `openmusabaqa.org` did not resolve). While the host serves a 404, no crawler can index the site and Search Console verification will fail. Confirm the Vercel project still exists, the production deployment is assigned to that alias, and that the domain is not protected by deployment authentication. The `metadataBase` fallback points at `https://openmusabaqa.vercel.app`; override it with `NEXT_PUBLIC_SITE_URL` if the canonical host changes.
