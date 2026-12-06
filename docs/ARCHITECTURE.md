# Architecture

This document explains how Chorewheel is put together and why. It follows the
[C4 model](https://c4model.com/) from the outside in: context, containers, components,
then the flows that matter most. Decisions with real trade-offs are recorded as
[ADRs](adr/README.md).

## Goals and constraints

| Goal | What it means in practice |
| --- | --- |
| **Fair by construction** | Who does a chore on a given day is computed from the calendar, not stored state, so it can't drift or be "gamed" by re-opening the app. |
| **Kid-friendly sign-in** | Children don't need an email address: a family code, their name and a 4-digit PIN. |
| **Trustworthy points** | Points are an append-only ledger. A task can credit points once; a reward request reserves points until a parent decides. |
| **One codebase for phones and the web** | Expo + React Native, exported to the web with react-native-web for demos and CI. |
| **Runs with one command** | `docker compose up --build` starts PostgreSQL, the API and the web build. |

Non-goals for 0.1.0: push notifications, offline mode, multiple households per account,
photo proof of chores. See the [roadmap](../README.md#roadmap).

## System context (C4 level 1)

```mermaid
flowchart TB
    parent["<b>Parent</b><br/>[Person]<br/>Sets up chores and rewards,<br/>reviews finished work"]
    kid["<b>Child</b><br/>[Person]<br/>Checks off chores,<br/>saves points for rewards"]
    cw["<b>Chorewheel</b><br/>[Software System]<br/>Rotates chores fairly, tracks approvals,<br/>points, streaks and reward requests"]
    expo["<b>Expo Go / app stores</b><br/>[External System]<br/>Runs the native app on phones"]

    parent -- "Uses (phone or browser)" --> cw
    kid -- "Uses (phone or browser)" --> cw
    cw -. "Distributed through" .-> expo

    classDef person fill:#0F766E,stroke:#115E59,color:#FFFFFF
    classDef system fill:#1D4ED8,stroke:#1E3A8A,color:#FFFFFF
    classDef external fill:#9CA3AF,stroke:#6B7280,color:#FFFFFF
    class parent,kid person
    class cw system
    class expo external
```

Two kinds of people use one system. Parents configure the household and review work;
children see their own list, tick things off and spend points. Phones run the app
through Expo Go (or a development build); browsers load the exported web build.

## Containers (C4 level 2)

```mermaid
flowchart LR
    parent["<b>Parent</b><br/>[Person]"]
    kid["<b>Child</b><br/>[Person]"]

    subgraph boundary["Chorewheel [Software System]"]
        app["<b>Mobile app</b><br/>[Expo SDK 58, React Native,<br/>Expo Router, TanStack Query]<br/>iOS / Android via Expo Go,<br/>web via react-native-web"]
        web["<b>Web host</b><br/>[nginx]<br/>Serves the exported web build"]
        api["<b>API</b><br/>[Node 22, Fastify 5, Zod,<br/>Drizzle ORM]<br/>REST + OpenAPI, JWT auth,<br/>rotation and review rules"]
        db[("<b>Database</b><br/>[PostgreSQL 16]<br/>Households, chores, tasks,<br/>rewards, points ledger")]
    end

    parent --> app
    kid --> app
    web -- "HTML/JS bundle" --> app
    app -- "JSON over HTTPS<br/>Bearer JWT" --> api
    api -- "SQL (node-postgres pool)" --> db

    classDef person fill:#0F766E,stroke:#115E59,color:#FFFFFF
    classDef container fill:#2563EB,stroke:#1E3A8A,color:#FFFFFF
    classDef store fill:#1E40AF,stroke:#1E3A8A,color:#FFFFFF
    class parent,kid person
    class app,web,api container
    class db store
    style boundary fill:#F8FAFC,stroke:#1E3A8A,stroke-dasharray: 5 5,color:#1E3A8A
```

| Container | Technology | Responsibility |
| --- | --- | --- |
| Mobile app | Expo SDK 58, React Native 0.88, Expo Router, TanStack Query | All screens; caches server state; stores the session token in SecureStore (localStorage on web). |
| Web host | nginx | Serves the static `expo export --platform web` output with SPA fallback. |
| API | Node 22, Fastify 5, Zod, Drizzle ORM, `@fastify/jwt` | REST endpoints, validation, authorisation, the rotation and review rules, OpenAPI. |
| Database | PostgreSQL 16 | Source of truth. Constraints back up the business rules (unique task per chore and day, one ledger entry per task). |

## Components of the API (C4 level 3)

```mermaid
flowchart LR
    app["Mobile app"]

    subgraph apiBox["API [Fastify]"]
        routes["<b>Routes</b><br/>auth, household, chores,<br/>tasks, rewards<br/>(Zod request/response schemas)"]
        auth["<b>Auth hook</b><br/>JWT verify +<br/>member reload"]
        services["<b>Services</b><br/>AuthService, HouseholdService,<br/>ChoreService, TaskService,<br/>RewardService"]
        domain["<b>Domain rules</b><br/>schedule.ts (rotation)<br/>workflow.ts (state machines)<br/>streak.ts"]
        drizzle["<b>Drizzle ORM</b><br/>schema.ts + SQL migrations"]
        swagger["<b>OpenAPI</b><br/>@fastify/swagger"]
    end
    db[("PostgreSQL")]

    app --> routes
    routes --> auth
    routes --> services
    routes -. "generate spec" .-> swagger
    services --> domain
    services --> drizzle --> db

    classDef c fill:#DBEAFE,stroke:#1D4ED8,color:#1C1917
    class routes,auth,services,domain,drizzle,swagger c
```

```
api/src
├── app.ts                # buildApp(): plugins, error envelope, route registration
├── server.ts             # process entry: config, DB pool, graceful shutdown
├── config.ts             # env parsing with Zod (fails fast on bad config)
├── schemas.ts            # Zod request/response schemas → validation + OpenAPI
├── routes/               # thin HTTP adapters, one file per resource
├── services/             # use cases; own transactions and authorisation checks
├── domain/               # pure rules, no I/O
│   ├── schedule.ts       #   occurrences + rotation (occurrence n → pool[n mod size])
│   ├── workflow.ts       #   task and reward-request state machines
│   └── streak.ts         #   streak calculation
├── db/                   # Drizzle schema, client, migration runner
├── lib/                  # dates (time-zone aware "today"), errors, password hashing
└── scripts/              # seed, OpenAPI export
```

The rule of thumb: **routes** translate HTTP, **services** decide who may do what and
wrap writes in transactions, **domain** code is pure and unit-tested exhaustively.

## Mobile app structure

```
mobile/src
├── app/                       # Expo Router: every file is a screen
│   ├── _layout.tsx            # providers: SafeArea, React Query, Session
│   ├── index.tsx              # redirect to /today or /sign-in
│   ├── (auth)/sign-in.tsx     # parent (email) / kid (code + PIN) tabs
│   ├── (auth)/sign-up.tsx     # create a household
│   └── (app)/                 # guarded: redirects to sign-in without a session
│       ├── (tabs)/            # Today · Chores* · Approvals* · Rewards · Family  (*parents)
│       ├── chore-form.tsx     # create / edit / remove a chore (modal)
│       ├── reward-form.tsx
│       ├── member-form.tsx    # add a child with a PIN
│       └── member/[id].tsx    # points history
├── api/                       # fetch client, types, React Query hooks
├── auth/session.tsx           # session context: restore, sign in/out, 401 handling
├── components/                # TaskCard, pickers, UI primitives
└── lib/                       # formatting, validation, storage
```

Role-specific UI is decided by the session (`isParent`): parent-only tabs use
`href: null` for children. The API enforces every rule independently; hiding a button
is a convenience, not a control.

## Key flows

### Sign-in

```mermaid
sequenceDiagram
    autonumber
    actor K as Child
    participant A as Mobile app
    participant S as SecureStore / localStorage
    participant API as API (Fastify)
    participant DB as PostgreSQL

    K->>A: Family code, name, PIN
    A->>API: POST /api/v1/auth/kid-login
    Note over API: Rate limited (10/min per IP)
    API->>DB: Find child by invite code + name (case-insensitive)
    DB-->>API: member row (pin_hash)
    API->>API: bcrypt compare (dummy hash if not found)
    alt valid
        API-->>A: 200 {token (JWT, 7d), member, household}
        A->>S: Save token
        A->>A: Navigate to Today
    else invalid
        API-->>A: 401 invalid_credentials
        A-->>K: "Those sign-in details do not match"
    end

    Note over A,API: Every later request
    A->>API: GET /api/v1/... (Authorization: Bearer JWT)
    API->>API: Verify signature and expiry
    API->>DB: Reload member (removed members lose access)
    API-->>A: 200 data, or 401 → app clears token and signs out
```

### Completing and reviewing a chore

```mermaid
sequenceDiagram
    autonumber
    actor K as Child
    actor P as Parent
    participant A as Mobile app
    participant API as API
    participant DB as PostgreSQL

    K->>A: Open Today
    A->>API: GET /tasks?from&to
    API->>DB: Load active chores + rotation pools
    API->>API: planTasks(): occurrence n → pool[n mod size]
    API->>DB: INSERT tasks ... ON CONFLICT (chore_id, due_on) DO NOTHING
    API-->>A: Today's tasks
    K->>A: "I did it!"
    A->>API: POST /tasks/{id}/complete
    API->>DB: SELECT task ... FOR UPDATE
    API->>API: transitionTask(todo, complete, child) → submitted
    API->>DB: UPDATE task status = submitted
    API-->>A: Task (Waiting for approval)

    P->>A: Open Approvals
    A->>API: GET /approvals
    API-->>A: Submitted tasks + reward requests
    alt Looks good
        P->>A: Approve
        A->>API: POST /tasks/{id}/approve
        API->>DB: UPDATE status = approved
        API->>DB: INSERT points_ledger (+points, task_id UNIQUE)
    else Needs another go
        P->>A: Send back with note
        A->>API: POST /tasks/{id}/reject {note}
        API->>DB: UPDATE status = rejected, note
    end
    API-->>A: Updated task (app then refreshes balances and streaks)
```

### Task lifecycle

```mermaid
stateDiagram-v2
    direction LR
    [*] --> todo : generated from chore schedule
    todo --> submitted : complete (child, approval needed)
    todo --> approved : complete (no approval needed, or by parent) / +points
    submitted --> approved : approve (parent) / +points
    submitted --> rejected : reject with note (parent)
    rejected --> submitted : complete again (child)
    rejected --> approved : complete (parent) / +points
    todo --> excused : excuse (parent)
    submitted --> excused : excuse (parent)
    rejected --> excused : excuse (parent)
    excused --> todo : reopen (parent)
    approved --> [*]

    note right of approved
        Terminal. Points are credited once:
        points_ledger.task_id is UNIQUE.
    end note
```

### Reward requests

```mermaid
stateDiagram-v2
    direction LR
    [*] --> requested : redeem (child)<br/>needs available ≥ cost<br/>points reserved
    requested --> approved : approve (parent) / −cost
    requested --> declined : decline (parent)
    requested --> cancelled : cancel (child who asked)
    approved --> [*]
    declined --> [*]
    cancelled --> [*]
```

## Data flow

Level 0 shows what crosses the system boundary; level 1 shows which process owns which
data store.

```mermaid
flowchart LR
    parent(["Parent"])
    kid(["Child"])
    system(("0<br/>Chorewheel"))

    parent -- "sign-up / sign-in<br/>chores, rewards, children<br/>approve / send back / excuse" --> system
    system -- "family progress, approval queue<br/>balances, streaks, family code" --> parent
    kid -- "family code + name + PIN<br/>'I did it!'<br/>reward requests" --> system
    system -- "today's chores, feedback notes<br/>points to spend, streak" --> kid

    classDef ext fill:#FEF3C7,stroke:#B45309,color:#1C1917
    classDef proc fill:#CCEBE6,stroke:#0F766E,color:#1C1917,stroke-width:2px
    class parent,kid ext
    class system proc
```

```mermaid
flowchart LR
    parent(["Parent"])
    kid(["Child"])

    p1(("1<br/>Authenticate"))
    p2(("2<br/>Manage household<br/>& chores"))
    p3(("3<br/>Plan tasks<br/>(rotation)"))
    p4(("4<br/>Review workflow"))
    p5(("5<br/>Rewards &<br/>points"))

    d1[("D1 households / members")]
    d2[("D2 chores / chore_assignees")]
    d3[("D3 tasks")]
    d4[("D4 rewards / redemptions")]
    d5[("D5 points_ledger")]

    parent -- "credentials" --> p1
    kid -- "code, name, PIN" --> p1
    p1 <-- "verify hash" --> d1
    p1 -- "JWT" --> parent & kid

    parent -- "chore definitions,<br/>children" --> p2
    p2 --> d1
    p2 --> d2

    d2 -- "schedule + pool" --> p3
    p3 -- "idempotent inserts" --> d3

    kid -- "complete" --> p4
    parent -- "approve / reject / excuse" --> p4
    p4 <--> d3
    p4 -- "+points" --> d5

    kid -- "redeem" --> p5
    parent -- "approve / decline" --> p5
    p5 <--> d4
    p5 <-- "balance check / -points" --> d5
    p5 -- "balances, streaks" --> parent & kid

    classDef ext fill:#FEF3C7,stroke:#B45309,color:#1C1917
    classDef proc fill:#CCEBE6,stroke:#0F766E,color:#1C1917
    classDef store fill:#F1EEE7,stroke:#6B645A,color:#1C1917
    class parent,kid ext
    class p1,p2,p3,p4,p5 proc
    class d1,d2,d3,d4,d5 store
```

## How the rotation works

1. A chore has a schedule (`once`, `daily`, or `weekly` with a weekday bit mask) and an
   ordered pool of members (`chore_assignees.position`).
2. For any date, `occurrencesBefore()` counts how many times the chore happened since its
   start date. That count `n` picks the assignee: `pool[n mod pool.length]`.
3. When a screen asks for tasks in a date range, `ensureTasks()` plans every occurrence
   and inserts them with `ON CONFLICT (chore_id, due_on) DO NOTHING`.

Because the assignee is a pure function of the calendar, generating the same range twice,
or in different slices, gives identical results. Editing a chore deletes only *untouched
upcoming* tasks (status `todo`, due today or later) so they are re-planned from the new
definition, while history and work in progress stay put. See
[ADR-0002](adr/0002-calendar-derived-rotation.md).

## Cross-cutting concerns

| Concern | Approach |
| --- | --- |
| **Validation** | Zod schemas on every route (body, params, query). Errors return `400 validation_failed` with a `fields` map the app shows next to inputs. The database repeats key rules as `CHECK` constraints. |
| **Errors** | One envelope: `{ "error": { "code", "message", "fields?" } }`. Expected failures are `AppError`s with stable codes (`forbidden`, `invalid_transition`, `insufficient_points`, …). Unique violations map to `409`. Unknown errors are logged and return a generic `500`. |
| **Authentication** | HS256 JWT (7-day default) with member id, household id and role. Every request reloads the member, so removing a member revokes access immediately. See [ADR-0004](adr/0004-kid-pin-sign-in-and-jwt.md). |
| **Authorisation** | Household scoping on every query (other households' ids return `404`, not `403`). Parent-only actions are checked in services; children only ever see their own tasks, redemptions and ledger. |
| **Concurrency** | Task actions lock the task row (`SELECT … FOR UPDATE`). Reward requests lock the member row before checking the balance, so parallel requests can't overspend (covered by an integration test). |
| **Time** | Dates are `YYYY-MM-DD` strings. "Today" is computed in the household's IANA time zone; date arithmetic uses UTC so daylight-saving changes never shift a day. |
| **Security** | bcrypt for passwords and PINs, constant-time-ish login (dummy hash for unknown accounts), rate limiting on sign-in routes, CORS allow-list, secrets only from env, tokens in the OS keychain on devices. See [SECURITY.md](../SECURITY.md). |
| **Logging** | Fastify's pino logger with `authorization`, `password` and `pin` redacted. |
| **API docs** | OpenAPI 3.1 generated from the same Zod schemas; Swagger UI at `/docs` outside production; a test fails if `docs/openapi.yaml` is stale. |

## Deployment

```mermaid
flowchart TB
    subgraph phone["Phone"]
        expoGo["Expo Go / dev build<br/>(native iOS or Android)"]
    end
    subgraph browser["Browser"]
        spa["Exported web app<br/>(react-native-web)"]
    end

    subgraph host["Docker host  (docker compose)"]
        webC["<b>web</b> container<br/>nginx:1.29-alpine<br/>:8080 → 80"]
        apiC["<b>api</b> container<br/>node:22-alpine<br/>:4000<br/>entrypoint: migrate → seed if empty → serve"]
        dbC[("<b>db</b> container<br/>postgres:16-alpine<br/>:5432<br/>volume db-data")]
    end

    spa -- "GET / (static)" --> webC
    spa -- "HTTPS JSON" --> apiC
    expoGo -- "HTTPS JSON<br/>(EXPO_PUBLIC_API_URL)" --> apiC
    apiC -- "TCP 5432" --> dbC

    classDef node fill:#F1EEE7,stroke:#6B645A,color:#1C1917
    classDef c fill:#CCEBE6,stroke:#0F766E,color:#1C1917
    class expoGo,spa node
    class webC,apiC,dbC c
```

The API image runs migrations on start, optionally seeds the demo family when the database
is empty (`SEED_DEMO=true`), then serves on port 4000. The web image bakes
`EXPO_PUBLIC_API_URL` into the bundle at build time, so build it with the URL the browser
will use. For phones, run the Expo dev server and point `EXPO_PUBLIC_API_URL` at an API the
phone can reach (your computer's LAN IP or a deployed URL).

For a real deployment, put the API behind TLS (a managed PostgreSQL, the API container on
any container host, and the web build on static hosting), set a long random `JWT_SECRET`,
`NODE_ENV=production` and a precise `CORS_ORIGINS`. Native app binaries are built with
[EAS Build](https://docs.expo.dev/build/introduction/).

## Known limitations

- **Native builds are not exercised in CI.** Tests run under Jest (React Native renderer)
  and the Playwright smoke test runs the web export. iOS/Android were not run on a device
  or simulator for this release.
- **Rotation restarts its count when the pool changes.** After editing who takes turns,
  occurrence `n` maps into the new pool, so the next turn may not follow on from the last
  person who did it.
- **Lazy generation.** Tasks for past days are created when someone first views that
  range, so a chore nobody looked at still shows as missed — by design, but worth knowing.
- **One household per account,** no invitations by email, no password reset flow yet.
- **In-memory rate limiting** is per API instance; use a shared store (e.g. Redis) when
  running several replicas.
- **Token storage on the web** uses `localStorage`, which is readable by any script on the
  page; acceptable for the demo build, not for a hardened web product.
