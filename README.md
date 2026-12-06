<p align="center">
  <img src="docs/assets/logo.svg" alt="Chorewheel logo" width="96" height="96">
</p>

<h1 align="center">Chorewheel</h1>

<p align="center">
  <strong>Fair chore rotations, quick approvals and rewards worth saving for — a family chore chart for iOS, Android and the web.</strong>
</p>

<p align="center">
  <a href="https://github.com/YOUR-USERNAME/chorewheel/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/YOUR-USERNAME/chorewheel/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-0F766E.svg"></a>
  <img alt="Expo SDK 58" src="https://img.shields.io/badge/Expo-SDK%2058-000020?logo=expo&logoColor=white">
  <img alt="React Native 0.88" src="https://img.shields.io/badge/React%20Native-0.88-61DAFB?logo=react&logoColor=black">
  <img alt="Fastify 5" src="https://img.shields.io/badge/Fastify-5-202020?logo=fastify&logoColor=white">
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white">
</p>

---

## Why

"It's not my turn!" is the sound of a chore chart on a fridge. Paper charts don't know whose
turn it is, can't tell a parent that the dishwasher was "done" but the cutlery is still in
the basket, and lose track of who earned what.

Chorewheel keeps the rotation fair by working it out from the calendar, lets kids tick off
their own jobs on a phone or tablet, sends finished work to a parent for a quick thumbs-up,
and turns approved chores into points the kids can save up and spend on rewards the family
agrees on.

## Features

- **Fair rotations** — a chore repeats once, daily or on chosen weekdays and takes turns
  through the people you pick, in the order you pick. The same day always goes to the same
  person, whoever opens the app first.
- **Kid-friendly sign-in** — children use the family code, their name and a 4-digit PIN. No
  email needed.
- **"I did it!" → approve or send back** — kids mark jobs done; parents approve, or send them
  back with a note ("plates are still wet"). Quick chores can skip approval.
- **Catch-up list** — missed jobs from the past week stay visible until they're done or
  excused.
- **Points you can trust** — an append-only ledger, one credit per chore, and points reserved
  while a reward request is pending, so nothing is double-counted or overspent.
- **Reward shop** — kids see what they can afford and how far they are from the rest;
  parents approve, decline or retire rewards.
- **Streaks** — consecutive days with every chore done; free and excused days don't break it.
- **Family overview** — today's progress per child, the approval queue with a badge, and each
  child's points history.
- **Time-zone aware** — "today" is the family's today, wherever the server runs.

## Screenshots

Captured from the real app (web build, phone-sized viewport) by the Playwright smoke test.

| Parent · Today | Approvals | New rotating chore |
| :---: | :---: | :---: |
| <img src="docs/screenshots/parent-today.png" alt="Parent's Today screen with each child's progress and a catch-up list" width="250"> | <img src="docs/screenshots/approvals.png" alt="Approvals queue with chores to check and a reward request" width="250"> | <img src="docs/screenshots/chore-form.png" alt="Chore form with weekly days and rotation order" width="250"> |

| Kid · Today | Kid · Rewards | Points history |
| :---: | :---: | :---: |
| <img src="docs/screenshots/kid-today.png" alt="Child's Today screen with points, streak and chores" width="250"> | <img src="docs/screenshots/kid-rewards.png" alt="Child's reward shop with progress towards rewards" width="250"> | <img src="docs/screenshots/points-history.png" alt="Points history for a child" width="250"> |

More: [sign-in](docs/screenshots/sign-in.png) · [chores](docs/screenshots/chores.png) ·
[family](docs/screenshots/family.png)

## Tech stack

| Layer | Technology |
| --- | --- |
| Mobile app | [Expo](https://expo.dev) SDK 58, React Native 0.88, React 19, [Expo Router](https://docs.expo.dev/router/introduction/), TanStack Query 5, Expo SecureStore, TypeScript (strict) |
| Web build | `expo export --platform web` (react-native-web), served by nginx |
| API | Node.js 22, [Fastify](https://fastify.dev) 5, [Zod](https://zod.dev) 4 + `fastify-type-provider-zod`, `@fastify/jwt`, `@fastify/rate-limit`, `@fastify/swagger` |
| Database | PostgreSQL 16, [Drizzle ORM](https://orm.drizzle.team) + drizzle-kit SQL migrations |
| Auth | bcrypt-hashed passwords and PINs, HS256 JWT bearer tokens |
| Tests | Vitest (API unit + integration on real PostgreSQL), Jest + React Native Testing Library (app), Playwright (browser smoke test) |
| Tooling | ESLint, Prettier, GitHub Actions, Dependabot, Docker Compose |

## Architecture

```mermaid
flowchart LR
    parent(["Parent"]) --> app
    kid(["Child"]) --> app
    app["Expo app<br/>iOS · Android · Web"] -- "JSON + JWT" --> api["Fastify API<br/>routes → services → domain rules"]
    api -- "Drizzle / SQL" --> db[("PostgreSQL 16")]
```

The API is layered: **routes** validate and translate HTTP, **services** enforce who may do
what inside transactions, and **pure domain modules** hold the rules — the rotation
(`occurrence n → pool[n mod size]`), the task and reward-request state machines, and streaks.
Tasks are generated lazily and idempotently from the calendar, so there's no scheduler to
run. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ·
[database](docs/DATABASE.md) · [API](docs/API.md) · [decisions](docs/adr/README.md).

## Quick start

### With Docker (one command)

```bash
git clone https://github.com/YOUR-USERNAME/chorewheel.git
cd chorewheel
docker compose up --build
```

| What | Where |
| --- | --- |
| Web app | <http://localhost:8080> (use your browser's phone view for the intended layout) |
| API | <http://localhost:4000> |
| API docs (Swagger UI) | <http://localhost:4000/docs> |

On first start the API applies migrations and loads the demo family (only when the database
is empty). Set `SEED_DEMO=false` to start with an empty database.

### Local development

Requirements: Node.js 22+, PostgreSQL 16 (or `docker compose up -d db`).

```bash
# 1. Database (skip if you use your own PostgreSQL)
docker compose up -d db

# 2. API
cd api
cp .env.example .env
npm ci
npm run db:migrate
npm run db:seed          # demo family (wipes existing data)
npm run dev              # http://localhost:4000

# 3. App (in another terminal)
cd mobile
cp .env.example .env     # EXPO_PUBLIC_API_URL=http://localhost:4000
npm ci
npm run web              # opens the app in your browser on http://localhost:8081
```

### On your phone (Expo Go)

1. Install **Expo Go** from the App Store or Google Play.
2. In `mobile/.env`, set `EXPO_PUBLIC_API_URL` to an address your phone can reach, e.g.
   `http://192.168.1.20:4000` (your computer's LAN IP). The API listens on `0.0.0.0`, so
   it's reachable on your network as long as your firewall allows port 4000.
3. `cd mobile && npm start`, then scan the QR code with the camera (iOS) or Expo Go
   (Android).

> **Native builds weren't run in CI.** Automated checks cover the app with Jest under the
> React Native test renderer and a Playwright run of the web export in Chrome. The iOS and
> Android apps weren't run on a simulator or device for this release; use Expo Go as above,
> or build binaries with [EAS Build](https://docs.expo.dev/build/introduction/)
> (`npx eas-cli@latest build`).

## Demo accounts

Loaded by `npm run db:seed` (and by Docker on first start): **The Tan Family**, time zone
Asia/Kuala_Lumpur, with three weeks of history.

| Who | Sign in with | Secret |
| --- | --- | --- |
| Mei (parent) | `mei@chorewheel.test` | `chorewheel123` |
| Daniel (parent) | `daniel@chorewheel.test` | `chorewheel123` |
| Ethan (child) | family code `MAPLE-2026`, name `Ethan` | PIN `1111` |
| Sofia (child) | family code `MAPLE-2026`, name `Sofia` | PIN `2222` |
| Leo (child) | family code `MAPLE-2026`, name `Leo` | PIN `3333` |

### A five-minute tour

1. Sign in as **Mei**. *Today* shows each child's progress and a *Catch up* list of missed
   jobs. The *Approvals* badge counts work waiting for you.
2. In *Approvals*, approve one chore and **Send back** another with a note. Sofia's pending
   request for extra screen time is there too.
3. In *Chores*, tap **+ New**: "Fold the laundry", 12 points, weekly on Wed and Sat. Tap Leo,
   Ethan and Sofia in the order they should take turns.
4. In *Family*, note the family code, then **Sign out**.
5. Choose **I'm a kid** and sign in as **Sofia** (`MAPLE-2026`, `Sofia`, `2222`). Tap
   **I did it!** on a chore, then ask for "Pick the Friday movie" in *Rewards* — the points
   are reserved straight away.
6. Sign back in as **Daniel** and approve the request; Sofia's points history shows the debit.

## Configuration

API (`api/.env`, see [`api/.env.example`](api/.env.example)):

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | — (required) | PostgreSQL connection string |
| `JWT_SECRET` | — (required) | At least 32 characters; signs access tokens |
| `JWT_TTL` | `7d` | Token lifetime (`1h`, `7d`, …) |
| `PORT` / `HOST` | `4000` / `0.0.0.0` | Where the API listens |
| `CORS_ORIGINS` | `http://localhost:8081,http://localhost:8080` | Comma-separated browser origins allowed to call the API |
| `NODE_ENV` | `development` | `production` hides Swagger UI and makes the seed refuse to run without `--force` |
| `LOG_LEVEL` | `info` | `fatal` … `trace`, or `silent` |
| `TEST_DATABASE_URL` | `postgres://chorewheel:chorewheel@localhost:5432/chorewheel_test` | Database the integration tests truncate and reuse |
| `SEED_DEMO` | `true` in Docker Compose | Container only: load the demo family if the database is empty |

App (`mobile/.env`, see [`mobile/.env.example`](mobile/.env.example)):

| Variable | Default | Description |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | `http://localhost:4000` | API base URL as seen from the device. Baked into the bundle at build time. Android emulator: `http://10.0.2.2:4000`. |

## Scripts

| Where | Command | What it does |
| --- | --- | --- |
| `api/` | `npm run dev` | Start the API with reload (tsx watch) |
| `api/` | `npm run build` / `npm start` | Compile to `dist/` / run the compiled server |
| `api/` | `npm run db:migrate` | Apply SQL migrations |
| `api/` | `npm run db:generate` | Generate a migration after editing `src/db/schema.ts` |
| `api/` | `npm run db:seed` | Reset and load the demo family (`-- --if-empty` to keep data) |
| `api/` | `npm test` | Unit + integration tests (`test:unit`, `test:integration`) |
| `api/` | `npm run openapi` | Regenerate `docs/openapi.yaml` from the route schemas |
| `api/`, `mobile/` | `npm run lint` / `format` / `format:check` / `typecheck` | ESLint, Prettier, TypeScript |
| `mobile/` | `npm start` / `npm run web` | Expo dev server (Expo Go QR code) / open in the browser |
| `mobile/` | `npm run build:web` | Export the static web build to `mobile/dist` |
| `mobile/` | `npm test` | Jest + React Native Testing Library |
| `e2e/` | `npm run serve` | Serve `mobile/dist` on port 8080 with SPA fallback |
| `e2e/` | `npm run smoke` / `npm run screenshots` | Playwright flow in a phone-sized browser / also refresh `docs/screenshots` |

## Project structure

```
chorewheel/
├── api/                     # Fastify + Drizzle REST API
│   ├── drizzle/             #   SQL migrations
│   ├── src/
│   │   ├── domain/          #   pure rules: schedule/rotation, state machines, streaks
│   │   ├── services/        #   use cases, transactions, authorisation
│   │   ├── routes/          #   HTTP layer with Zod schemas
│   │   ├── db/              #   schema, client, migration runner
│   │   ├── lib/             #   dates, errors, password hashing
│   │   └── scripts/         #   seed, OpenAPI export
│   ├── test/unit/           #   Vitest unit tests
│   ├── test/integration/    #   API tests against PostgreSQL
│   └── Dockerfile
├── mobile/                  # Expo app (iOS, Android, web)
│   ├── src/app/             #   Expo Router screens: (auth), (app)/(tabs), forms
│   ├── src/api/             #   fetch client, types, React Query hooks
│   ├── src/auth/            #   session context
│   ├── src/components/      #   TaskCard, pickers, UI kit
│   ├── src/__tests__/       #   Jest + RNTL tests
│   ├── assets/              #   icons and splash
│   ├── nginx.conf
│   └── Dockerfile
├── e2e/                     # Playwright smoke test + static server
├── docs/                    # architecture, database, API, ADRs, diagrams, screenshots
├── .github/                 # CI workflow, Dependabot, issue/PR templates
└── docker-compose.yml
```

## Testing

```bash
cd api && npm test       # 46 unit + 48 integration tests (needs PostgreSQL; see TEST_DATABASE_URL)
cd mobile && npm test    # 26 Jest + React Native Testing Library tests
```

- **API unit tests** cover dates and time zones, the rotation (including a brute-force check
  of weekly occurrence counting), both state machines, streaks and the OpenAPI document
  (which must match `docs/openapi.yaml`).
- **API integration tests** run the real app against PostgreSQL through `fastify.inject`:
  sign-up and sign-in, rate limiting, household isolation, roles, the full review workflow,
  rotation re-planning after edits, and a concurrency test that fires parallel reward
  requests and checks nothing is overspent.
- **App tests** cover formatting and validation helpers, the API client, the task card,
  pickers, and the sign-in and Today screens with a mocked API.
- **Browser smoke test** (`e2e/smoke.mjs`) runs the exported web app in a 390 × 844 viewport:
  wrong password, parent sign-in, approve and send back, create a chore, kid sign-in with
  PIN, complete a chore, request a reward, parent approval and points history. It fails on
  any browser console error.

```bash
# Smoke test against a running API with demo data
cd mobile && npm run build:web
cd ../e2e && npm ci && npx playwright install chromium
npm run serve &            # http://localhost:8080
npm run smoke              # or: npm run screenshots
```

## Deployment

- **Containers:** `api/Dockerfile` (multi-stage, runs migrations on start, non-root user,
  health check) and `mobile/Dockerfile` (exports the web build, serves it with nginx). Build
  the web image with `--build-arg EXPO_PUBLIC_API_URL=https://api.example.com`.
- **Production settings:** HTTPS in front of the API, `NODE_ENV=production`, a long random
  `JWT_SECRET`, exact `CORS_ORIGINS`, managed PostgreSQL with backups. See
  [SECURITY.md](SECURITY.md#deploying-safely).
- **Native apps:** build and submit with [EAS](https://docs.expo.dev/eas/) and point
  `EXPO_PUBLIC_API_URL` at the deployed API.

## Roadmap

- [ ] Push notifications for "waiting for approval" and reward decisions
- [ ] Keep rotation order when the pool changes (rotation anchor)
- [ ] Photo proof for chores that need it
- [ ] Invite a co-parent by email; password reset
- [ ] Weekly summary per child and printable chart
- [ ] Generated TypeScript client from the OpenAPI spec
- [ ] Offline queue for check-offs on flaky Wi-Fi
- [ ] Native builds in CI with EAS

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Security issues: [SECURITY.md](SECURITY.md).
Publishing your own copy: [PUSHING.md](PUSHING.md).

## License

[MIT](LICENSE)
