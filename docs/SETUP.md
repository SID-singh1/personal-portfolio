# Turning on analytics, phone pings and the AI chat (Vercel)

Everything works without any setup. These steps make it better.
All settings live in **Vercel → your project → Settings → Environment Variables**.
After adding variables, **redeploy** (Deployments → ⋯ → Redeploy) so they take effect.

## 1. Storage for analytics (5 min, free)

Without this, events only show up in Vercel → Logs and the dashboard can't keep history.

1. Vercel → your project → **Storage** → **Create Database** → **Upstash for Redis** (free plan) → connect it to the project.
2. That's it. It adds `KV_REST_API_URL` and `KV_REST_API_TOKEN` automatically.

## 2. Your private dashboard (1 min)

1. Add variable `STATS_KEY` = any long random password.
2. Open `https://<your-site>/#stats` and enter it. It's saved in that browser.

Opening `#stats` also stops that browser from counting in your stats. On your phone, either open `#stats` once
or visit `https://<your-site>/?notrack` once.

What it shows: visits per day, unique visitors, where they came from, locations, resume opens (SDE vs AI/ML),
email copies, how far people scroll and which sections they reach, median time on page, which project cards get
opened, mascot answers, feedback text, what people asked the chat, secrets found, and a live event feed.

## 3. Know which channel works: `?ref=` links

Share links with a tag and the dashboard groups visits by it:

- LinkedIn profile/featured: `https://<your-site>/?ref=linkedin`
- Job forms: `https://<your-site>/?ref=naukri`, `?ref=wellfound`, `?ref=referral`…
- Cold emails: `https://<your-site>/?ref=email-<company>`

## 4. Phone pings (optional, Telegram, 3 min)

Get a message when someone opens your resume, copies your email, leaves feedback, or starts a chat.

1. In Telegram, message **@BotFather** → `/newbot` → copy the token.
2. Send any message to your new bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates`
   and copy `"chat":{"id": ...}`.
3. Add variables `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.

(Discord/Slack instead: add `NOTIFY_WEBHOOK_URL`. Choose which events ping you with `NOTIFY_EVENTS`,
default `RESUME_OPEN,MASCOT_FEEDBACK,FEEDBACK,COPY_EMAIL,CHAT,ALL_EGGS`.)

## 5. Real AI answers in "Ask my AI twin" (optional, free)

Without a key, the chat answers from a built-in knowledge base (`src/data/assistant.js`): fast, free, never wrong,
but it only knows what's written there. With a key, it answers anything about your profile in natural language,
still grounded only in your profile.

- **Gemini (recommended):** create a key at aistudio.google.com → add `GEMINI_API_KEY`.
  Optional `GEMINI_MODEL` (default `gemini-flash-latest`).
- **Groq (backup/alternative):** create a key at console.groq.com → add `GROQ_API_KEY`.
  Optional `GROQ_MODEL` (default `llama-3.3-70b-versatile`).

With both set, it fails over from Gemini to Groq, then to the built-in answers.
Limits: 15 messages per visitor per 10 min and 400 per day, so the free tier can't be drained.

## Local development

`npm run dev` runs the same `/api` functions locally. Events go to `telemetry_events.jsonl`, and `#stats` works
without a key. Put keys in `.env.local` (gitignored) to test the AI chat locally.

## Where things live

| What | File |
|---|---|
| All profile content | `src/data/profile.js` |
| Chat knowledge + AI rules | `src/data/assistant.js` |
| Mascot questions + image config | `src/data/avatar.js` (guide: `docs/MASCOT.md`) |
| Secrets list | `src/utils/eggs.js` |
| API functions | `api/telemetry.js`, `api/stats.js`, `api/chat.js` |
| Link-preview image | `public/og.png` (regenerate: `python scripts/make_og_image.py public`) |
