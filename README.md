# Millet Mama Marketing Autopilot

The founder picks a topic. AI writes a version for each channel, and code checks every draft against the brand rules. She approves and picks a time, and a cron job publishes to **Telegram** and **Discord** at that time, even with the browser closed. Instagram, LinkedIn and email versions are generated as copy-ready drafts.

Design notes, decisions and trade-offs are in [BUILD_LOG.md](BUILD_LOG.md).

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in what you have
npm run dev                  # http://localhost:3000
npm test                     # guardrails, publisher, timezone, generation parsing
```

With no `DATABASE_URL` set, the app uses PGlite, a real Postgres compiled to WASM that runs inside the Node process and stores data in `./.pglite`. You don't need a database server to try it.

## Set up the real channels (about 15 minutes)

1. **Gemini**: create a key in Google AI Studio and set it as `GEMINI_API_KEY`. The free tier is enough.
2. **Telegram**: in Telegram, open @BotFather and send `/newbot` to get `TELEGRAM_BOT_TOKEN`. Create a public test channel, add the bot as an admin with permission to post, and set `TELEGRAM_CHAT_ID=@your_channel_name`.
3. **Discord**: create a test server, then go to channel settings > Integrations > Webhooks > New webhook > Copy URL, and set it as `DISCORD_WEBHOOK_URL`.
4. **Postgres (Supabase)**: in your project, click Connect > Direct > Transaction pooler (port 6543), copy the URI, put your database password in it, and set it as `DATABASE_URL`. Tables, row-level security and the 30 seed topics are set up on the first request.
5. **Vercel**: import the repo, add all the env vars above plus a random `CRON_SECRET` (and optionally `APP_PASSWORD`), then deploy.
6. **cron-job.org**: create a job for `https://<your-app>.vercel.app/api/cron/publish` (GET or POST), every minute, with request header `x-cron-secret: <CRON_SECRET>`.

## Map of the code

| File | What it does |
|---|---|
| `lib/brand.ts` | Products, pillars, channels and seed topics (from `data/`) |
| `lib/guardrails.ts` | Deterministic brand-rule checker (never trusts the AI) |
| `lib/generate.ts` | Gemini call (cheapest model first), prompt, JSON parsing |
| `lib/publish.ts` | Cron worker: claim, re-check, send, retry, log |
| `lib/db.ts`, `lib/schema.ts` | Postgres connection, 3 tables, seeding |
| `lib/time.ts` | UTC in the DB, India time on screen |
| `app/actions.ts` | Every button's server-side action |
| `app/api/cron/publish/route.ts` | The endpoint cron-job.org calls |
| `app/page.tsx`, `create/`, `queue/`, `history/` | The four screens |
| `proxy.ts` | Optional password for the whole UI |
