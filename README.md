# ajwa-in

A study tracker with an issue-tracker spine. Plan what you need to study, then log the hours you
actually put in — and let the two numbers argue with each other. A board, a plan for later,
estimates, work logging — without the corporate SaaS surface, because the people using it are
already stressed.

---

## Quick start

```bash
npm run install:all          # installs root, server and web dependencies
cp server/.env.example server/.env
npm run dev                  # API on :4000, web on :5173
```

Open <http://localhost:5173> and create an account. Every new account is seeded with a sample
semester — 11 issues across four subjects and a few weeks of study history — so the board and
reports are never empty on first run.

### Other commands

| Command             | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | Runs API and web dev server together                |
| `npm run build`     | Compiles the server and builds the web bundle       |
| `npm run typecheck` | Typechecks both packages                            |
| `npm start`         | Runs the compiled API (build first)                 |

---

## Architecture

```
ajwa-in/
├── server/                  Express + TypeScript + SQLite
│   └── src/
│       ├── index.ts         App entry, middleware, error handling
│       ├── db.ts            Connection and schema
│       ├── lib/
│       │   ├── auth.ts      JWT signing and the requireAuth middleware
│       │   ├── domain.ts    Zod schemas, key generation, issue hydration
│       │   └── seed.ts      Starter project for new accounts
│       └── routes/          auth · issues · worklog · settings
└── web/                     React 18 + Vite + TypeScript
    └── src/
        ├── context/         Auth · Data · Timer · Toast providers
        ├── components/      Shell, issue card, dialogs, primitives
        ├── views/           Board · Later · Focus · Reports · Settings · Auth
        ├── hooks/           useAudio (Web Audio synthesis)
        ├── lib/             Typed API client, shared types, formatters
        └── styles/          Design tokens and global stylesheet
```

**Data flow.** `DataContext` owns issues, worklog, settings and the active issue; it calls the typed
client in `lib/api.ts` and applies optimistic updates so dragging a card feels instant, rolling back
if the request fails. `TimerContext` sits above the views so a running block survives navigation —
switch to Reports mid-session and the countdown keeps going, with the remaining time mirrored in the
top bar.

**Auth.** Passwords are hashed with bcrypt; sessions are JWTs (30-day expiry) held in
`localStorage` and sent as a bearer token. Every data route is behind `requireAuth` and scoped by
`user_id`, so one account cannot read or modify another's issues. Cross-user requests return `404`
rather than `403` to avoid confirming that a record exists.

**Database.** SQLite via `better-sqlite3`, in WAL mode with foreign keys enforced. Multi-step writes
(creating an issue with its steps, seeding an account) run inside transactions. Issue keys come from
a per-user, per-subject counter table, so one student's `MATH-7` is independent of another's.

---


## Daily briefing & productivity score

The Dashboard opens with two things, computed fresh on every load:

- **Today's briefing** — the board re-ranked into what actually matters today (overdue first,
  then priority and due date), plus a review count, a neglected-subject check ("Physics hasn't
  seen a focus block in 6 days"), and a one-line coach message built from real numbers, not a
  canned quote.
- **Productivity score** — a 0–100 composite of consistency, on-time completion, focus time,
  review health and deadline risk, with a 14-day trend line.

Both are rule-based: heuristics and SQL over data ajwa-in already has (issues, worklog, reviews),
not an LLM call. No API key, no network request, nothing new leaves the server. The scoring logic
lives in `server/src/lib/insights.ts`, including an explicit note on the one approximation it
makes (an issue's "done as of day D" is inferred from its current status and `updated_at`, since
status history isn't kept) — the trend is meant to be directionally useful, not a ledger.

## Spaced repetition (Review)

Mastering a topic used to be the end of its life in the tracker. Now it's the start of a review
cycle. The moment an issue reaches **Mastered**, ajwa-in creates a review card powered by
[FSRS](https://github.com/open-spaced-repetition/ts-fsrs) (the Free Spaced Repetition Scheduler),
and the **Review** view resurfaces that topic on the day you're about to forget it. Grade your recall
— Again / Hard / Good / Easy — and the next review is scheduled automatically, adapting to how well
you remembered.

It runs entirely inside the server: no external API, no accounts, nothing leaves the database, so
there is no added privacy surface. Endpoints live under `/api/reviews`; scheduling logic is in
`server/src/lib/reviews.ts`. Scheduling is at day granularity (topics resurface on a future day
rather than being re-drilled minutes later like flashcards).

## API

All routes are prefixed `/api`. Everything except `/auth/register` and `/auth/login` needs
`Authorization: Bearer <token>`.

| Method   | Route               | Purpose                                              |
| -------- | ------------------- | ---------------------------------------------------- |
| `POST`   | `/auth/register`    | Create an account, seed a project, return a token     |
| `POST`   | `/auth/login`       | Exchange credentials for a token                      |
| `GET`    | `/auth/me`          | Restore a session                                     |
| `GET`    | `/issues`           | All issues with steps and logged minutes              |
| `POST`   | `/issues`           | Create an issue                                       |
| `PATCH`  | `/issues/:id`       | Update any field, including the full step list        |
| `POST`   | `/issues/reorder`   | Persist a new card order                              |
| `DELETE` | `/issues/:id`       | Delete an issue and its steps                         |
| `GET`    | `/worklog`          | Raw work entries, newest first                        |
| `POST`   | `/worklog`          | Log a completed focus block                           |
| `GET`    | `/worklog/summary`  | Aggregates for Reports: by day, subject, status, streak |
| `GET`    | `/reviews`          | Spaced-repetition queue: due today + upcoming           |
| `GET`    | `/reviews/:id/preview` | Next interval for each grade (button labels)         |
| `POST`   | `/reviews/:id/grade`   | Grade recall (1–4) and reschedule the topic          |
| `GET`    | `/insights/briefing`| Today's plan: ranked priorities, overdue, review load, coach text |
| `GET`    | `/insights/score`   | 0–100 productivity score, its breakdown, and a 14-day trend |
| `GET`    | `/settings`         | Timer, sound and theme preferences                    |
| `PATCH`  | `/settings`         | Update preferences                                    |

Request bodies are validated with Zod, and errors come back as `{ "error": "..." }` written for a
person to read rather than a stack trace.

### Behaviour worth knowing

- Logging work against a `todo` issue moves it to `In progress`.
- Marking an issue `done` closes all of its steps; ticking the last step completes the issue.
- Changing an issue's subject re-keys it (`MATH-3` becomes `HIST-2`) — the key always reflects
  the group it's currently in.
- Resetting a focus block mid-session still logs whole minutes already spent — an interrupted block
  shouldn't erase the work.

---

## Design

The interface is its own visual identity, built around the mark ajwa-in already had — a seedling
breaking a bound page — rather than a shared corporate design system. Headings run in
[Fraunces](https://fonts.google.com/specimen/Fraunces), a serif with a slightly organic axis; body
and UI text is [IBM Plex Sans](https://fonts.google.com/specimen/IBM+Plex+Sans); issue keys, times
and other logged data are set in [IBM Plex Mono](https://fonts.google.com/specimen/IBM+Plex+Mono)
specifically because that data was measured, not written. Structure leans square — a card is a
logged entry — while tags and chips are fully round, like a stamp on that entry.

| Token    | Value                                                                          |
| -------- | ------------------------------------------------------------------------------- |
| Text     | `#1E2A1C` ink, `#4B5A41` muted, `#6B7A5E` dim                                    |
| Surfaces | `#F1F3EA` app (warm sage paper) / `#FFFEFB` cards; dark `#161C14` / `#1D2419`     |
| Border   | `#D7DCC6` light, `#2D3627` dark                                                  |
| Brand    | `#245F3A` forest green (`#8FC46F` in dark) from the logo, on every active state  |
| Subjects | Violet, deep teal, plum and seed-brown — kept clear of the green brand          |
| Geometry | 2–4px control radius (square, ledger-like), fully round chips and tags          |

`src/styles/tokens.css` is the single source of truth — every semantic variable is defined once,
and both light and dark themes come from the same names. See [`DESIGN.md`](./DESIGN.md) for the
full rationale.

**The growth ring** is the signature element. Every issue card carries a thin ring showing logged
time against its estimate, drawn like a tree's cross-section — a soft light-to-dark green gradient
over faint concentric growth lines — rather than a flat progress bar; the same component scales to
232px in the Focus view and becomes the timer itself, and again for the productivity score, so the
thing you plan with, the thing you work with, and the thing that shows you how it's going are
literally one object at different sizes.

Accessibility basics are in place: visible focus rings, labelled controls, `aria-pressed` on
toggles, keyboard-openable cards, and `prefers-reduced-motion` respected.

### Shortcuts

`C` create an issue · `/` search · `Esc` close a dialog or leave zero-distraction mode

---

## Deploying

The repo includes `render.yaml`, a [Render](https://render.com) Blueprint that deploys the whole
app — API and built frontend together — as one free web service, so there's no separate frontend
host and no CORS to configure:

1. Go to `https://render.com/deploy?repo=<this repo's URL>`.
2. Render reads `render.yaml` and proposes one service. Confirm the service name (it decides your
   URL, e.g. `https://ajwain.onrender.com`).
3. When prompted for `CORS_ORIGIN`, paste that same URL back in.
4. Deploy. `JWT_SECRET` is generated for you automatically.

This is genuinely free, but worth knowing: Render's free tier spins a service down after 15
minutes of no traffic, and its local disk doesn't survive a restart — so on the free plan, the
SQLite database resets periodically rather than persisting indefinitely. For data that always
sticks, the database would need to move to a separately-hosted Postgres instance (e.g. Supabase's
free tier); the app still uses `better-sqlite3` directly today, so that's a real migration, not a
config change.

## Notes for production

The server validates its own configuration at startup (`src/lib/env.ts`) and refuses to boot if
`JWT_SECRET` is missing, short, a placeholder, or if `CORS_ORIGIN` is missing or `*`. Copy
`server/.env.example`, set real values, and the app will tell you immediately if something's wrong
instead of running insecurely.

Already handled:

- **Config loading** — `server/.env` is loaded via `dotenv/config` at the very top of `index.ts`,
  before `lib/env.ts` validates it.
- **JWT secret** — required, validated, no fallback (`lib/env.ts`).
- **CORS** — explicit origin allowlist from `CORS_ORIGIN`, no wildcard (`index.ts`).
- **Auth rate limiting & brute force** — IP-based rate limit on `/api/*/auth/*`, plus a
  per-account+IP progressive lockout on `/auth/login` backed by SQLite (`lib/loginProtection.ts`).
- **Security headers** — Helmet with a CSP, HSTS in production, frame/sniffing protection
  (`index.ts`).
- **Structured logging** — Pino, JSON in production, request IDs on every request/response/error
  (`lib/logger.ts`).
- **SQLite stability** — WAL mode, `busy_timeout`, `synchronous = NORMAL`; multi-step writes already
  run inside `db.transaction(...)` in the route/lib layer.
- **API versioning** — routes live under `/api/v1/...`; `/api/...` is kept as a compatibility alias.
- **Health check** — `/api/health` reports DB connectivity, migration presence, uptime, and memory.

Still worth doing before a public/multi-user deployment:

- **JWT storage** — tokens are in `localStorage`, sent as a bearer token. That's a reasonable choice
  for a single-page app with no third-party scripts, but if you ever add any third-party JS, migrate
  to httpOnly cookies + CSRF tokens instead.
- **Error monitoring** — no Sentry/Rollbar/Bugsnag wired up. Pino's structured logs make this a
  fairly quick add once you have a DSN, but it requires an external account, so it wasn't added here.
- **PostgreSQL** — SQLite is fine for a single-server, single-writer deployment. If you need
  horizontal scaling or multiple app instances, plan a migration; the query layer isn't behind an
  abstraction yet, so this is a real rewrite, not a config change.
- **CI/CD, Docker, automated tests** — none of these exist yet. Worth adding once the project has
  more than one contributor or a real deployment target, but the specific setup (which registry,
  which host, which test runner) depends on choices only you can make.
