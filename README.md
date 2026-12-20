# Millet Mama Marketing Autopilot

The founder picks a topic. AI writes a version for each channel, and code checks every draft against the brand rules. She approves and picks a time, and a cron job publishes to **Telegram**, **Discord** and the **email newsletter** (Resend) at that time, even with the browser closed. Three channels publish for real through official APIs: Telegram, Discord and email, sent from a verified subdomain. Instagram and Facebook were attempted through the Meta APIs, but Meta for Developers phone verification never delivered the SMS code despite attempts since 19 Dec, so both ship as copy-ready drafts, alongside LinkedIn.

There is also a public brand site at `/site`. It has a scroll-scrubbed "Inside the pack" film, a product shelf with a cart, and a "Place order" button that thanks the visitor and asks them to join the newsletter instead of charging them. It records first-party funnel tracking (no cookies) and double-opt-in newsletter signups that the email channel sends to. Every live post ends with its own shop link, so Analytics shows which post brought visitors, carts and signups. Clean Millet 101 posts approve and schedule themselves (`AUTO_APPROVE=off` to disable), and an 8 am IST digest email tells the founder what goes out today and what needs her (set `DIGEST_TO`). The dashboard's **Analytics** page shows 14-day trend charts, the funnel and what each channel brought in; **Team** lists who can log in, lets the founder remove a teammate, and keeps the invite code behind a click. The founder can load clearly labelled demo data (a notice shows on every page while it is loaded; demo posts never publish, demo subscribers are never emailed, demo accounts can't log in) and remove it in one click. A helper bot in the corner answers "what should I post?" questions, and shoppers on `/site` get their own "Ask Mama" that answers only about the snacks, prices, millets and recipes: it never gives health advice, and every reply passes the brand checker before it is shown. **CSV export:** History and Analytics have download links for every post with its results (status, times in IST, errors, visitors, carts, signups, a demo column), the daily numbers and the per-channel numbers. **Post images:** "Make an image" on any Telegram, Discord, Instagram, Facebook or LinkedIn post asks Meta's Muse Image 2 for a food photo in the brand palette, then stamps the real Millet Mama logo in a round badge on a forest-green frame (`lib/brand-image.ts`), so every picture carries the same identity whatever the AI draws. A new or removed image sends the post back for approval. Telegram posts it as a photo with the text as the caption, Discord uploads it with the message, and the Instagram, Facebook and LinkedIn drafts get a Download link. Needs `MUSE_API_KEY` and billing on the Meta Model API team.

Design notes, decisions and trade-offs are in [BUILD_LOG.md](BUILD_LOG.md).

## Walkthrough video (4 min)

[![Walkthrough: the Create page with a Muse post image carrying the Millet Mama logo](docs/walkthrough.jpg)](docs/walkthrough.mp4)

[Watch docs/walkthrough.mp4](docs/walkthrough.mp4). It was recorded on the live site: login, Calendar, Create (drafts, brand-rule checks, a post image, a failing rule), Queue, History, Analytics with labelled demo data, Team, the helper bot, and the brand site's film, shelf, cart and launch countdown. Nothing was sent to Telegram, Discord or email while recording, and the posts it made were removed afterwards.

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
5. **Resend (email newsletter)**: verify a sending domain in Resend, create an API key allowed to send from it, and set `RESEND_API_KEY` and `EMAIL_FROM` (for example `Millet Mama <hello@your-domain>`). Set `SITE_URL` to the deployed URL so unsubscribe links point at it. Without a key, email posts fail with a clear message and welcome emails are skipped.
6. **Vercel**: import the repo, add all the env vars above plus a random `CRON_SECRET`, an `APP_PASSWORD` and an `INVITE_CODE`, then deploy. The dashboard has a login page: the founder logs in with the username `founder` and `APP_PASSWORD`; teammates create their own account at `/register` with `INVITE_CODE`. The brand site, cron and tracking stay public.
7. **cron-job.org**: create a job for `https://<your-app>.vercel.app/api/cron/publish` (GET or POST), every minute, with request header `x-cron-secret: <CRON_SECRET>`.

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
| `app/(dashboard)/` | Calendar, Create, Queue, History, Analytics (`charts.tsx`), Team, and the helper bot (`assistant.tsx`) |
| `lib/mailer.ts` | Resend newsletter sends (batches of 100), welcome email, signed unsubscribe links |
| `lib/site-store.ts` | Brand-site events, subscribers, order wishes, server-side cart pricing |
| `lib/assistant.ts` | Both helper bots: the dashboard one and the shoppers' one on `/site` (catalogue-only prompt, replies re-checked) |
| `app/api/export/route.ts`, `lib/csv.ts` | CSV downloads (posts, daily, channels); cells starting with = + - @ are made plain text |
| `lib/image.ts`, `lib/brand-image.ts` | Post images: the Muse Image 2 prompt and client, then the logo badge and frame added to every image |
| `app/site/` | The public brand site: film, shelf, cart, Ask Mama for shoppers (`ask.tsx`), newsletter, unsubscribe page |
| `app/api/track`, `app/api/unsubscribe` | First-party tracking beacon and one-click unsubscribe |
| `proxy.ts`, `app/guard.ts`, `lib/auth.ts`, `lib/users.ts`, `app/(auth)/` | Login and team registration: signed session cookie, scrypt-hashed passwords, rate-limited; checked again in every server action |
| `next.config.ts` | Security headers (CSP, HSTS, frame-deny), no source maps in production |
