# BUILD_LOG: Millet Mama Marketing Autopilot

## The problem, in my words

Priya runs a 6-person millet snack company. She is also the whole marketing team, so posting only happens when she has time, which is rarely. She doesn't need a social media suite. She needs something that turns "we should post about X" into finished, on-brand posts that **go out on their own at the right time**. It should only ask her for a few minutes of review, and it must **never** say something that could get the brand in trouble (health claims, or "sugar-free" on a jaggery cookie).

I designed for her: one non-technical person checking in a few minutes a day, on a tiny budget.

## How it works

```
  Founder (browser)
      │  pick topic + channels
      ▼
  Next.js server actions ──► Gemini (3.5 flash-lite, JSON) ──► draft text
      │                                                              │
      │◄────────── guardrail checker (plain code) ◄──────────────────┘
      │            blocked? one automatic AI retry with the problems listed,
      │            then "Regenerate with fix" button, or edit by hand
      ▼
  Postgres  posts: draft → approved → scheduled → publishing → published | failed
      ▲                                     │
      │                                     │ every minute
      │           cron-job.org ──POST /api/cron/publish (x-cron-secret)
      │                                     ▼
      │                         publishDue():
      │                          1. claim: UPDATE … SET status='publishing'
      │                             WHERE status='scheduled' AND due  (atomic)
      │                          2. re-run guardrails (blocked → failed)
      │                          3. send ──► Telegram Bot API sendMessage
      │                                  ──► Discord webhook ?wait=true
      │                          4. store message id, or retry/back off/fail
      └──────────── publish_log (every attempt) ◄─────┘
```

Screens: **Calendar** (month and week, colour per channel), **Create** (generate, pass/fail per rule, edit, approve, schedule), **Queue** (reschedule, unschedule), **History** (published and failed posts, retry, publish log, counts per channel, failure rate, pillar mix against the plan).

## Key decisions

| Decision | Options I considered | Why this one |
|---|---|---|
| Real channels: **Telegram + Discord**, then **email** (Resend, verified subdomain) | Instagram Graph API, LinkedIn, X, email | Both have official, free APIs that need no app review. Instagram needs a Business account and Facebook page linked through Meta app review, LinkedIn needs Community Management API approval, and X's free tier is write-limited and unstable. Telegram is also where a WhatsApp-style "community" audience lives. Email was added later through Resend from a verified subdomain. Instagram and Facebook were attempted through the Meta APIs, but Meta for Developers phone verification never delivered the SMS code despite attempts since 19 Dec, so both ship as copy-ready drafts, alongside LinkedIn. Drafts are clearly labelled "post by hand". |
| Scheduling: **external cron (cron-job.org) every minute** calling a protected endpoint | Vercel Cron, a queue (QStash/Inngest), a long-running worker | Vercel Hobby cron runs at most once a day, which fails the "schedule 10 minutes out" test. A queue adds a vendor and more moving parts. A 1-minute poll of a `status + scheduled_at` index is simple, survives restarts, and posts are at most ~1 minute late. The "Publish due now" button calls the same function. |
| Guardrails in **code**, not only in the prompt | Ask the model to self-check, or a second LLM as a judge | Prompts are suggestions. The brief says *never*. Regex rules are deterministic, testable and free. They run after generation, on every page view of a draft, before approve/schedule, and again right before sending. |
| Approval: **a human approves, except clean Millet 101 posts** | Approve everything by hand, or auto-approve every green post | Millet 101 (what a millet is, how to cook it) is the lowest-risk pillar. A Millet 101 post with zero violations *and* zero warnings approves itself; Telegram and Discord versions are scheduled for the next 10 am IST at least 2 hours away, so the founder can still unschedule from the Queue. The email version is only approved: it goes to the whole list, so a human picks the time. Any other pillar, or any warning, still needs a click. `AUTO_APPROVE=off` turns it off. |
| Model: **Gemini 3.5 Flash-Lite, falling back to 3.5 Flash** | gpt-4o-mini via OpenRouter (the first version used it), bigger "pro" models | Short social copy doesn't need a large model. Flash-Lite writes a post in about 1.5 seconds, supports a strict JSON output mode, and has a free tier, so the founder's Rs 5,000 budget isn't touched. The app tries the cheapest model first and only moves to Flash if Flash-Lite is unavailable (404), rate-limited (429) or down (5xx). A bad request or bad key stops immediately, because another model won't fix it. The key is sent in a header, never in the URL, and only from the server. |
| DB: **Supabase Postgres (Mumbai region) + Drizzle, 3 tables for posts (plus 3 for the brand site)**, created with `CREATE TABLE IF NOT EXISTS` on first request | Neon, Prisma + migrations, SQLite | Small enough to read in one screen. Postgres gives the atomic `UPDATE … RETURNING` the publisher's claim relies on. Supabase's free tier, in the region closest to Pune, is reached through its transaction pooler (port 6543), which suits serverless functions. Supabase also exposes every public table through an auto-generated REST API with a public key, so the app turns on row-level security with no policies: that API gets nothing, while the app (the table owner) is unaffected. Brand rules, products and pillars live in code (`lib/brand.ts`), so the rules and the prompt share one source. |
| Local dev DB: **PGlite** (Postgres in WASM) when `DATABASE_URL` is unset | Docker Postgres | No database server on the dev machine. The same SQL runs in tests and locally, and production uses real Postgres. |
| Email: **Resend as a third live channel** (the `email_draft` id is kept so old rows stay valid) | Brevo, Mailchimp, SMTP | Resend has a plain REST API, batch sends of 100, idempotency keys and a free tier. Each newsletter batch uses the key `newsletter-<post>-<batch>`, so a cron retry can't email anyone twice. Every email has a signed one-click unsubscribe link (RFC 8058 `List-Unsubscribe-Post`) and the fictional-brand note. A 4xx from Resend (bad key, domain not allowed) is permanent; a 5xx retries like the other channels. |
| Brand site: **"Place order" saves a wish, not a payment** | A real checkout | The brand is fictional, so taking money or addresses would be wrong. The cart is priced on the server (the browser's prices are ignored), the order wish stores only a random session id, and the visitor is thanked and invited to the newsletter. That turns purchase intent into subscribers the email channel can reach. |
| Tracking: **first-party beacon to `/api/track`** | Google Analytics, a pixel | No cookies, no IPs stored, no third-party script, so no consent banner. Events are allow-listed and the endpoint checks Origin, body size and a rate limit. The Insights page shows the funnel by distinct sessions. |
| Post tracking: **each live post ends with its own shop link** (`/site?src=telegram&p=<post id>`) | UTM tags read by an analytics tool, a link shortener | The link is added at send time, after the guardrail re-check, and left off if it would push a post past Telegram's or Discord's length limit. The tracker labels that visit with the post, and the visitor's later events (cart, order wish, signup) share the session, so Insights shows visitors, carts, orders and signups per post. Ids are joined against the posts table, so a forged link adds nothing. |
| Newsletter: **double opt-in** | Single opt-in | A signup gets a confirm email; only confirmed addresses get newsletters. That stops typos and pranks from mailing strangers and protects the sending domain. The confirm link opens a page with a button (POST), because mail scanners open links on their own. Addresses that signed up before this counted as confirmed. |
| Security: **headers + server-side checks** | Obfuscating the front end | Browser JavaScript can always be read, so nothing secret lives there. Keys stay in env vars on the server; every dashboard server action re-checks the password (`requireDashboard()`), the proxy locks an IP out after 10 wrong guesses, CSP/HSTS/frame-deny headers are set, production source maps are off, and every table has RLS. |
| Daily digest: **the every-minute cron sends it, once, after 8 am IST** | Vercel Cron, a second cron-job.org job | No new moving part. The first cron run after 8 am claims the day in a one-row `app_state` table (`INSERT … ON CONFLICT DO UPDATE … WHERE value <> today RETURNING`), so overlapping runs send one email. A temporary Resend failure hands the claim back and the next minute retries; a permanent one waits for tomorrow instead of retrying all day. It runs after publishing, so it can't delay a post. Lists the next 24 hours (auto-approved posts included), drafts waiting, failures, and the site's last 24 hours. Goes to `DIGEST_TO`; unset means off. |
| Auth: **login page with a founder login plus invite-only team accounts** (first version: HTTP basic auth) | Basic auth, open sign-up, an auth provider (Clerk, Supabase Auth) | Basic auth worked but showed the browser's grey popup and had no way to log out. Now the founder logs in as `founder` with `APP_PASSWORD`, and the other five teammates register with the team invite code (`INVITE_CODE`; unset closes registration), because open sign-up on a private dashboard would let anyone in. Passwords are scrypt-hashed. The session is a 7-day HMAC-signed, httpOnly cookie, verified in the proxy and again in every server action. Login is limited to 10 tries per IP per 10 minutes. ponytail: sessions are stateless, so a deleted account keeps access until its cookie expires. No external auth vendor for six people. |

## Cases handled

From the brief:
- **Schedule +10 min, close the browser, it publishes.** The server cron does the work; the browser is not involved.
- **Failure is visible.** Every attempt goes to `publish_log`. Failed posts show the exact error in History, in red on the calendar, and in "This week: N failed" on the calendar header, with a Retry button.
- **It retries.** Platform errors (5xx, 429, network) retry 3 times with backoff (+2 min, then +4 min). After that the post is marked `failed`.
- **Expired or revoked token.** A 401/403/404 from Telegram or Discord is treated as permanent: the post fails at once with a plain message ("Telegram bot token is invalid or revoked") instead of retrying pointlessly or failing silently. Missing env vars fail the same way.
- **Never posts twice.** The cron claims a post with one atomic `UPDATE posts SET status='publishing' WHERE id=? AND status='scheduled'`. Only the run that changes the row sends; overlapping runs get 0 rows and skip. A test fires 3 overlapping runs and checks exactly one send. The platform message id is stored, and `idempotency_key` (post id + channel) is unique.
- **Brand rules.** Health/medical claims, weight loss, "sugar-free" on jaggery/cane-sugar products (and a warning when it appears anywhere else), banned words, more than 2 emojis, more than 5 hashtags, ALL CAPS, competitor names, customer reviews/names, and "baked not fried" on non-baked products.
- **Channel formats.** Instagram under 150 words with 3-5 hashtags, Facebook at most 3 hashtags, LinkedIn 120-250 words, email subject under 50 characters, Telegram 4096 and Discord 2000 character limits.
- **Month at a glance.** Calendar month and week views, and pillar mix against the 25/25/20/15/15 targets.

Cases I found that the brief doesn't mention:
- **A cron run dies mid-send** (function timeout). The post would sit in `publishing` forever. After 10 minutes it is marked `failed` with "check the channel before retrying". I chose to *surface* it rather than auto-resend, because auto-resending risks the double post the brief warns about.
- **A post is edited after approval.** Any edit moves it back to `draft`, so it is re-checked and re-approved. A scheduled post can't be changed into something that skips review.
- **Guardrails changed between approval and send.** The cron re-checks; a post that now fails is marked `failed` with reason `guardrail_blocked`, and nothing is sent.
- **"A tasty treat" vs "treats diabetes".** The checker blocks the verb ("can treat", "treating", "treatment") but allows the snack word "treat", so normal food copy isn't flagged.
- **Product named in the text but not linked.** "The Sankranti Gift Box is sugar-free" is blocked even if no product was picked, because the checker also looks for product names in the text.
- **Ragi Choco Cookies aren't on sale until 15 January.** The product facts given to the AI say "launching 15 January (not on sale yet)".
- **Timezone.** The DB stores UTC; every screen and the date picker use India time (`Asia/Kolkata`). Calendar days are bucketed by India date, so a 1 am IST post doesn't land on the previous day. This is covered by tests.
- **Discord @everyone.** The webhook sends `allowed_mentions: { parse: [] }`, so AI text can never ping the whole server.
- **Telegram link previews** are turned off so posts stay clean.
- **Bad AI output** (not JSON, empty body) shows a readable error on the Create page instead of crashing. If one channel fails, the others are still saved.

## What didn't work, and where I corrected the AI

- **PGlite crashed under Turbopack** with a confusing "path must be a string… received URL" error: bundling broke its WASM file lookup. Fixed with `serverExternalPackages: ["@electric-sql/pglite"]`.
- **Next.js 16 Cache Components** threw "used `Date.now()` while prerendering" on the dashboard. The scaffold turns this mode on by default. Fixed with `await connection()` at the top of each page, since every page shows live data.
- **The React purity lint rule** rejected `Date.now()` inside components. I moved clock reads into named helpers in `lib/time.ts` (`tenMinutesFromNow`, `daysAgo`).
- **The first idea for health claims blocked the word "treat"**, which would have flagged "a tasty treat". I narrowed it to verb forms and wrote a test for the false positive.
- **Retry design.** The first idea was "retry 3 times on any error". I split errors into permanent (bad token, deleted webhook, 400) and temporary ones, because retrying a revoked token three times only delays the founder finding out.
- **The prompt alone wasn't trusted.** Even with rules in the prompt, a model may write "helps with digestion" or "guilt-free". Generation auto-retries once with the violations listed. If it still fails, the post stays a flagged draft and can't be approved.

- **Switched AI provider mid-build.** I started on OpenRouter (gpt-4o-mini), then moved to Google Gemini to use the free tier. My first choice, `gemini-2.5-flash`, returned "no longer available to new users", so I moved to the 3.5 generation, cheapest model first. Only `lib/generate.ts` changed; the prompt, the JSON parsing and the guardrails stayed the same. In a live run (weekend combo topic, jaggery cookies), Telegram, LinkedIn and email drafts all passed every brand rule on the first try, about 1.4 seconds each. The email draft ended with hashtags, so I added "No hashtags" to the email instructions.

- **The calendar crashed only in production.** The month query filters on `coalesce(published_at, scheduled_at)`, a raw SQL expression with no column type. PGlite (local and tests) accepted a JavaScript `Date` there, but the real `postgres` driver on Vercel rejected it ("argument must be of type string… received Date"). I found it in Vercel's runtime logs. The fix passes ISO strings with an explicit `::timestamptz` cast. Lesson: the local database isn't a perfect stand-in, so I re-ran the query against Supabase with the production driver before redeploying.

- **The Resend key was refused for the domain.** The first sends returned 403 "not authorized to send emails from …". The verified domain was `mm.rishi-poddar.site`, not the one I had assumed; switching the sender to `hello@mm.rishi-poddar.site` fixed it. Because 403 is treated as permanent, the post failed at once with Resend's message instead of retrying three times, which is the behaviour I wanted.
- **The rate limiter imported `next/headers`,** which broke the plain Node tests. I changed it to take a `Headers` object (`ipFrom(h)`) so it is testable without Next.
- **The first password lock-out still let a correct password through while locked.** I moved the lock check before the password check, so a guessing IP can't get lucky.

- **Production hung, twice, in ways local runs couldn't show.** (1) Setup ran `ALTER TABLE` on every cold start. Each one takes an exclusive lock and queues behind any open read, so one slow request made every new instance's setup time out, cron included. Setup now checks the catalog first and skips all DDL when nothing is missing. (2) The Insights page sent 6 queries at once through a pool of 3 connections. Past the pool size, postgres.js pipelines queries onto busy connections, and Supabase's transaction pooler never answers them. I reproduced it from my machine against the real database (pool of 1: hangs; pool of 10: fine) before changing the pool to 10. PGlite in tests has no pooler, which is why the suite stayed green: a second case of "the local database isn't the real one".

- **The scroll film felt stuck.** It pinned for 3 screens and jumped about 5 frames per mouse-wheel notch, the end button sat 140 px off-centre, and on phones the floating cart button covered the caption. Now the picture eases toward the scroll position (about 8 in-between frames per notch; still the same frame for the same position, forward and back, checked in a browser), it pins for 2 screens, frames load coarse-to-fine, and both overlaps are fixed.
- **Analytics, Team and demo data.** Insights became Analytics (`/insights` redirects): three small daily column charts for visitors, add-to-carts and signups (one series each, not one chart with two axes), a table view of the same numbers, and per-channel posts, failures, visitors and signups. Team lists accounts; the founder can remove one (two-step confirm, and the session stops working at once because every request checks the account still exists). Demo data is seeded from a fixed random seed and every row carries a marker, so it is removable in one go and can never send. A first version read the demo flag in the static shell, so the notice was frozen at build time; it now waits for the request.
- **Ask Mama for shoppers, and CSV export.** The shoppers' bot is public, so it sees only the catalogue (never dashboard data), may not ask for personal details, and its reply goes through the same checker as posts: a reply with a health claim or an avoided word is swapped for a fixed safe answer. It is limited per visitor and capped at 300 questions an hour overall so strangers can't use up the free Gemini quota. The CSV export guards against spreadsheet formula injection, since post text is free text. Building it showed that the cart drawer sat off-screen on phones (the browser's default dialog max-width beat our width); both drawers now pin to the right edge.
- **Post images with a fixed identity.** Gemini's free tier has no image quota, so images come from Meta's Muse Image 2 through its OpenAI-style endpoint. AI models redraw logos badly, so the logo is never asked of the AI: the prompt asks for a food photo in the brand palette with the bottom-right corner left plain, and the server then stamps the real logo in a cream badge on a forest-green frame with Next's built-in image renderer (no new dependency). Images live in their own table so lists of posts never load image bytes.

## Walkthrough video

[docs/walkthrough.mp4](docs/walkthrough.mp4), 4 minutes, 1080p. It was recorded with Puppeteer against the live site, logged in as the founder. The password was read from `.env` and typed only into the masked field. A drawn cursor shows each click, and every scene has a plain caption. It covers:

- login, Calendar, and Create: drafts, the brand-rule checks, a Muse image with the logo badge, and a health claim the checker blocks
- Queue, History and Analytics, with the demo notice on screen
- Team, the helper bot, and the brand site: film, shelf, cart, thank-you and countdown

The recording was not allowed to send anything:

- The image went on the Instagram draft, which never publishes.
- The Telegram and Discord posts that auto-approve scheduled were unscheduled right after recording.
- The posts, the image, and the site visits tagged with the recording session were deleted afterwards.

**What didn't work:**

- Puppeteer's own recorder fell about 20 seconds behind real time, so the ending got cut off. The recorder now saves each screen frame with its real timestamp, and ffmpeg rebuilds the timing from those.
- Captions drawn over the page hid the buttons, so they moved to a band under the page.
- Gemini took 34 seconds once and Muse took 13. Those waits are sped up on screen with a caption that gives the real time.
- The Create scene was re-recorded on its own later, to add the image step, and spliced in.

## What's missing or fragile, and what I'd do next

- **No real engagement numbers.** Telegram channel stats and Discord webhooks don't give post-level metrics to a bot. The History page says this plainly. Next: Instagram/LinkedIn insights once API access is approved.
- **Instagram, Facebook and LinkedIn are drafts only.** Instagram and Facebook were attempted through the Meta APIs, but Meta for Developers phone verification never delivered the SMS code despite attempts since 19 Dec, so both ship as copy-ready drafts, alongside LinkedIn. Next: Instagram Graph API publishing (needs a Business account and Meta app review) and the LinkedIn Community Management API. Email is now live through Resend.
- **The rate limiter is in memory.** Each serverless instance has its own counts, so limits are per instance. Next: a shared store (Upstash Redis or a Postgres table) if abuse shows up.
- **Backoff reuses `scheduled_at`.** On retry the post's time moves forward 2 or 4 minutes, and the original time stays visible in the publish log. A separate `next_attempt_at` column would be cleaner.
- **Cron granularity is about 1 minute,** and it depends on cron-job.org being up. A second free pinger (or Vercel Cron as a daily safety net) would add redundancy; the claim makes double-firing safe.
- **Images cost money per image.** Post images use Muse Image 2 ($0.01 an image). Billing is set up on the Meta team; without it, Meta refuses and the card shows a plain-English error. Each image is stored as a ~2 MB branded PNG in Postgres, so the Supabase free tier holds about 190; past that, store the AI JPEG and brand it when served. The image content isn't checked by the keyword rules, so the founder's approval covers it (a new image resets approval).
- **The keyword checker can be fooled by creative spelling.** An LLM second opinion that can only *add* warnings (never clear a block) would catch more.

## Running cost

| Item | Cost |
|---|---|
| Gemini 3.5 Flash-Lite | ~900 input + ~250 output tokens per post. The free tier covers Millet Mama's volume (5 channels × 7 topics a week is about 35-70 calls), so it's **Rs 0**. On the paid tier the same volume would still cost only a few rupees a month. |
| Vercel Hobby, Supabase free, cron-job.org, Telegram Bot API, Discord webhooks | **Rs 0** |
| Resend free tier (3,000 emails a month, 100 a day) | **Rs 0** at launch-list size |
| Meta Muse Image 2 (post images) | $0.01 per image returned (failed or refused images are free). One image per post at 35-70 posts a month is about **Rs 30-60 a month**. |
| **Total** | **About Rs 30-60 a month** (only the images cost money), against a Rs 5,000 budget |
