# highscanner-web

Marketing site for [HighScanner](https://highscanner.pl) — a price tracker for
medical cannabis in Polish pharmacies.

Stack:

- Next.js 16 (App Router, TypeScript)
- Tailwind CSS v4
- Deployed on Vercel
- DNS via Cloudflare

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Build

```bash
npm run build
npm run start
```

## Related

- Telegram bot: [@high_scanner_bot](https://t.me/high_scanner_bot)
- Discord: discord.gg/qBDz9z2VDX
- Main project: `/home/trebusz/weed-bot` (scrapers + bot backend, private)

# Demand-prioritized refresh

Search results come from the existing price snapshot and render immediately. A
city-specific search may separately request a refresh; the FastAPI service
validates the city/product, rate-bounds repeat work through freshness and task
deduplication, caps active web-created jobs at 20, then creates HIGH-priority
jobs in the existing `/api/tasks` queue. Active scraper-flavor phones already consume that queue through
`POST /api/tasks/next`. A phone is not guaranteed to be online, so the UI must
keep describing refresh as background work and let the user recheck the saved
results.

To enable this path, set the same private `HIGHSCANNER_WEB_REFRESH_KEY` in the
FastAPI service and the Next.js server environment (for example, Vercel project
environment variables). Keep it out of client bundles and never reuse the
scraper key. The API route is `/api/demand/refresh`; it accepts only strain and
city, not a URL. City-wide refreshes are deliberately not queued. Until both
environments have the key and the backend route is deployed, the web UI reports
that on-demand refresh is not configured and continues to show cached data.
