# 0001. Expo mobile app with a Fastify + Drizzle API on PostgreSQL

- Status: Accepted
- Date: 2026-12-06

## Context and problem statement

Chorewheel is used on phones by parents and children, often standing in the kitchen. It
needs a real backend (several people share one household's data), relational integrity
(tasks, points and requests must never disagree) and a way to demo and test the UI in a
browser without simulators.

## Decision drivers

- One UI codebase for iOS, Android and a browser demo
- Strong typing shared in spirit between client and server
- Validation that also produces API documentation
- Constraints and transactions for points and approvals
- Everything must install and run in CI without native toolchains

## Considered options

1. **Expo (React Native) + Node/Fastify + Drizzle + PostgreSQL**
2. Expo + Go (chi, pgx) + PostgreSQL
3. Expo + Supabase-style PostgREST
4. Flutter + any backend

## Decision outcome

Chosen option: **1**.

- **Expo SDK 58 with Expo Router** gives file-based navigation, Expo Go for running on a
  phone without native builds, and `expo export --platform web` for browser demos and the
  Playwright smoke test.
- **Fastify 5 + Zod** (via `fastify-type-provider-zod`): one schema validates requests,
  serialises responses and generates OpenAPI 3.1.
- **Drizzle ORM** keeps SQL visible, generates plain SQL migrations, and supports the
  partial and expression indexes and `CHECK` constraints we rely on.
- **PostgreSQL 16** for transactions, row locks (`FOR UPDATE`) and constraints.

Option 2 was the first choice for variety across this portfolio, but the Go module proxy
was not reachable from the build environment, so dependencies could not be fetched
reliably; Node shares tooling with the Expo app and keeps one language across the repo.
Option 3 moves business rules into SQL policies, which makes the rotation and review rules
harder to unit-test. Option 4 would mean a second language and no React Native web export.

### Consequences

- Good: one language (TypeScript) across API, app and tests; the API contract is generated,
  not hand-written.
- Good: CI can run everything on a plain Ubuntu runner.
- Bad: types are not literally shared between `api/` and `mobile/` (the app has its own
  `api/types.ts`); the OpenAPI spec is the source of truth. A generated client is on the
  roadmap.
- Bad: native iOS/Android builds are not part of CI; they're run manually with Expo Go/EAS.
