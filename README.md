# Menu Picker

Today's lunch menus from restaurants around the office, in one place, with team voting on where to go.
Every weekday morning the app scrapes the restaurants' websites (and one Facebook photo read by a vision model), caches the result and lets colleagues vote in real time. Supports multiple offices, each protected by its own password.

**Live:** https://menu-picker-three.vercel.app

## Highlights

- **Scheduled scraping**: Vercel cron every weekday at 06:55 and 08:30 UTC (the second run catches a late Facebook post), with a GitHub Action as a backup. A later run only retries restaurants that failed earlier that day, so each site is fetched successfully once per day.
- **AI OCR for image-only menus**: U Sotonů only posts a photo of its chalkboard on Facebook. Facebook hides page posts from logged-out visitors, but still server-renders the timeline for search crawlers, so the scraper reads today's post from that JSON, downloads the photo and transcribes it with Gemini (Google AI Studio free tier). No login, no headless browser, no manual upload. The photo is copied to Blob and opens from the card's `[FOTO]` button, with a link to the Facebook post.
- **Shared voting**: votes are stored in Upstash Redis and polled every 10 s, with rate limiting.
- **Multi-office**: a Leaflet map of offices, each unlocked by a password (HMAC hash, JWT cookie via `jose`).
- **Caching done right**: menus live in Vercel Blob, pages are server-rendered with fetch tags and invalidated after each successful scrape.

## Architecture

```mermaid
flowchart LR
  cron[Vercel cron / GitHub Action] --> scrape[/api/scrape/]
  scrape --> web[Restaurant websites]
  scrape --> fb[Facebook photo] --> gemini[Gemini OCR]
  scrape --> blob[(Vercel Blob<br/>menu JSON)]
  scrape -->|revalidateTag| next[Next.js app]
  next --> blob
  next <-->|votes| redis[(Upstash Redis)]
  user[Colleagues] --> next
```

Prague time, date and weekend handling live in one helper (`lib/prague-time.ts`). Each scraper is a thin wrapper around a shared `runScraper` that exports a parse function and a config, so adding a restaurant is a small, isolated change.

## Tech stack

Next.js 16 (App Router, cache tags), React 19, TypeScript, Tailwind CSS 4, Vercel Blob, Upstash Redis, Leaflet, jose, AI SDK + Gemini, GitHub Actions, Vitest.

## Local development

```bash
npm install
vercel env pull .env.local --yes   # BLOB_READ_WRITE_TOKEN, KV_REST_*, AUTH_SECRET, CRON_SECRET, GEMINI_API_KEY
npm run dev                         # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run scrape` | Runs all scrapers and uploads the JSON to Blob |
| `npm test` | Vitest |
| `npm run lint` | ESLint |

To preview a specific day outside scraping hours, set `MENU_DATE_OVERRIDE=2025-05-23` in `.env.local`.

## Adding a restaurant or an office

1. Add a pin to `lib/offices.ts` (`restaurants: [{ name, coords }]`).
2. For a new restaurant, add a scraper in `lib/scrapers/` (parse function + `runScraper` wrapper), register it in `app/api/scrape/route.ts` and `scripts/scrape.ts`, and add a fallback in `lib/menu.ts`.
3. A new office is a single entry in `OFFICES` with `id`, `name`, `coords`, `passwordHash` and its restaurants.

## Troubleshooting

- **Stale menu**: the menu blob is cached for 300 s under the `menu` tag. Only the cron route invalidates it, so after a local or GitHub Action scrape wait 5 minutes or call `/api/scrape`.
- **One restaurant shows "fetch failed"**: a temporary block or a changed page. Retry, then check the logs and adjust its scraper.
- **The Facebook menu did not update**: the `/api/scrape` response lists each restaurant's error. "Dnešní menu ještě není na Facebooku" means they had not posted yet; the 08:30 UTC run retries. Check that `GEMINI_API_KEY` is set; the OCR model can be swapped with `USOTONU_OCR_MODEL`.

---

Built by [Andrej Meliška](https://andrej.meliska.sk/) for the lunch decisions at our office.
