# smoke-sched

Sends smoking-break reminder SMS messages via [SMS Gate](https://sms-gate.app), spread
across configured daily time windows. Deployable to Railway as a small Node/TypeScript
service.

## How it works

Rather than keeping precise in-process timers (which don't survive restarts/redeploys),
this service leans on SMS Gate's own `scheduleAt` field: once a day it computes the next
`DAYS_AHEAD` days of ping times and enqueues them all as future-dated messages against the
SMS Gate cloud API. SMS Gate holds and delivers them even if this service is down or
redeployed in the meantime. Each ping gets a deterministic id (`smoke-<date>-<index>`), so
re-running the enqueue job (on boot, or if the cron fires twice) is a no-op for pings
already scheduled.

Cigarette count is distributed proportionally across your windows by duration (largest-
remainder rounding), then evenly spaced within each window and given a small random jitter
so the pings don't feel robotic.

## Setup

1. In the SMS Gate Android app, enable **Cloud server** (Home tab) and note the Server
   address, Username, Password, and Device ID shown there.
2. Copy `.env.example` to `.env` and fill in `SMS_GATE_USERNAME` / `SMS_GATE_PASSWORD` /
   `PHONE_NUMBERS`, then adjust `SMOKING_WINDOWS`, `CIGARETTES_PER_DAY`, `TIMEZONE` as
   desired.
3. `npm install`
4. `npm run dev` for local development, or `npm run build && npm start` to run compiled.

## Deploying to Railway

1. Push this repo to GitHub and create a new Railway project from it (or `railway init` /
   `railway up` from this directory). Railway auto-detects the Node project via Nixpacks
   and uses `railway.json`'s build/start commands.
2. In the Railway service's **Variables** tab, set everything from `.env.example`
   (`SMS_GATE_USERNAME`, `SMS_GATE_PASSWORD`, `PHONE_NUMBERS`, `SMOKING_WINDOWS`, etc.).
   `PORT` is injected automatically by Railway — no need to set it.
3. Set `API_TOKEN` to a random secret. Every route except `GET /health` requires
   `Authorization: Bearer <API_TOKEN>` once it's set — the service is reachable from the
   public internet, so this stops anyone else from changing your schedule or sending SMS
   through your device. The service still boots without it, but logs a loud warning.
4. Deploy. On boot the service immediately enqueues the next `DAYS_AHEAD` days of pings,
   then re-runs daily at `CRON_SCHEDULE` (default `5 0 * * *`, i.e. 00:05 in `TIMEZONE`).

## Config

All of `.env.example`'s schedule-related variables (`CIGARETTES_PER_DAY`, `SMOKING_WINDOWS`,
`TIMEZONE`, `PHONE_NUMBERS`, `MESSAGE_TEMPLATE`, `DAYS_AHEAD`, `JITTER_MINUTES`) can also be
changed at runtime via `PUT /config` without a redeploy. Runtime overrides live in memory
only and reset to the env-var defaults on restart — set the env vars to whatever you want
as the durable baseline, and use the API for day-to-day tweaks.

`SMOKING_WINDOWS` windows may not cross midnight — split an overnight window into two
(e.g. `22:00`–`23:59` and `00:00`–`01:00`) if you need one.

## API

All routes except `GET /health` require `Authorization: Bearer <API_TOKEN>` if `API_TOKEN`
is set.

- `GET /health` — liveness check (used by Railway's health check).
- `GET /config` — current effective config.
- `PUT /config` — partial update, validated; returns the merged config.
- `POST /config/reset` — clears runtime overrides, reverting to env-var defaults.
- `GET /schedule/preview?date=YYYY-MM-DD` — computes (without sending) the ping times for a
  given date, defaulting to today.
- `POST /schedule/run` — manually re-runs the enqueue job for the next `DAYS_AHEAD` days.
- `POST /test-sms` — sends one immediate (non-scheduled) message, optionally
  `{"text": "..."}`, useful for confirming credentials/device connectivity.

## Notes

- `PHONE_NUMBERS` is who receives the reminders — typically your own number, since SMS Gate
  sends *from* your Android device's SIM.
- SMS Gate's cloud free tier and message queue have limits; if `/test-sms` or the daily
  enqueue logs `503`, the device is likely offline or the queue is backed up.
