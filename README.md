# ajwa-in

A study tracker with an issue-tracker spine. Plan what you need to study, then log the hours you
actually put in — and let the two numbers argue with each other.

ajwa-in borrows its structure from tools like Jira (issues with keys, a sprint board, a backlog,
estimates, work logging) but drops the corporate surface for something calmer, because the people
using it are already stressed.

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
        ├── views/           Board · Backlog · Focus · Reports · Settings · Auth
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
- Changing an issue's subject re-keys it (`MATH-3` becomes `HIST-2`), the same way moving a Jira
  issue between projects re-keys it.
- Resetting a focus block mid-session still logs whole minutes already spent — an interrupted block
  shouldn't erase the work.

---

## Design

The interface is built on the [Atlassian Design System](https://atlassian.design) (ADS) — the same
The single brand accent is drawn from the ajwa-in logo (deep forest `#0F3122` and olive `#6E7A2E`),
so the app carries the identity while keeping ADS structure underneath.
foundation as Jira and Confluence — so it reads as a professional, familiar work tool rather than a
bespoke one. Colours are mapped to ADS design tokens by meaning, not picked by eye.

| Token    | ADS value                                                                     |
| -------- | ----------------------------------------------------------------------------- |
| Text     | `#172B4D` ink, `#44546F` subtle, `#626F86` subtlest                            |
| Surfaces | `#F7F8F9` app / `#FFFFFF` cards / `#F1F2F4` sunken; dark `#1D2125` / `#22272B`  |
| Border   | `#DFE1E6` light, `#2C333A` dark                                                |
| Brand    | `#245F3A` forest green (`#93C15C` in dark) from the logo, on every active state |
| Subjects | Purple, teal, plum and seed-brown dots — kept clear of the green brand         |
| Geometry | 3px control radius, ADS elevation shadows, the in-product system font stack    |

`src/styles/tokens.css` is the single source of truth: every semantic variable maps to an ADS
foundation, and both light and dark themes come from the same token names. Swapping the mapping there
re-themes the whole app.

**The work-log ring** is the one custom flourish. Every issue card carries a thin arc showing logged
time against its estimate; the same component scales to 232px in the Focus view and becomes the
timer itself — the thing you plan with and the thing you work with are literally one object at two
sizes.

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
