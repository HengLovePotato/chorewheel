# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/), and
this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-06

### Added

- Households with parent accounts (email + password) and child accounts (family code,
  name and 4-digit PIN).
- Chores that repeat once, daily or on chosen weekdays and rotate fairly through an
  ordered list of family members; tasks are generated idempotently from the calendar.
- Review workflow: children mark chores done, parents approve or send back with a note,
  excuse or reopen; chores can skip approval.
- Points ledger with balances, reserved points for pending reward requests, and a
  per-member points history.
- Reward shop with request, approve, decline and cancel.
- Daily streaks that ignore free and excused days, plus each child's best streak.
- Expo SDK 58 app (iOS, Android via Expo Go, and web) with Today, Chores, Approvals,
  Rewards and Family tabs, and forms for chores, rewards and children.
- Fastify 5 REST API with Zod validation, a consistent error envelope, rate-limited
  sign-in, and an OpenAPI 3.1 spec generated from the route schemas.
- PostgreSQL schema and migrations (Drizzle), constraints and indexes; demo seed with a
  realistic family.
- Tests: API unit and integration tests against PostgreSQL, Jest + React Native Testing
  Library tests for the app, and a Playwright smoke test of the web build.
- Docker Compose stack, Dockerfiles, GitHub Actions CI, Dependabot, issue and PR templates.
- Documentation: architecture (C4), database (ERD), API reference, ADRs, and Mermaid
  diagrams with rendered SVGs.

[Unreleased]: https://github.com/YOUR-USERNAME/chorewheel/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/YOUR-USERNAME/chorewheel/releases/tag/v0.1.0
