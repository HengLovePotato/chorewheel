# Contributing to Chorewheel

Thanks for helping! This guide covers how to set up, the conventions we follow, and what a
good pull request looks like.

## Ground rules

- Be kind. This project follows the [Code of Conduct](CODE_OF_CONDUCT.md).
- Report security problems privately — see [SECURITY.md](SECURITY.md).
- For anything bigger than a small fix, open an issue first so we can agree on the approach.

## Set up

You need Node.js 22+, PostgreSQL 16 (or Docker) and, for phones, the Expo Go app.

```bash
git clone https://github.com/YOUR-USERNAME/chorewheel.git
cd chorewheel
docker compose up -d db            # or use a local PostgreSQL 16

cd api
cp .env.example .env
npm ci
npm run db:migrate && npm run db:seed
npm run dev                        # http://localhost:4000 (Swagger UI at /docs)

cd ../mobile
cp .env.example .env
npm ci
npm run web                        # or: npm start, then scan the QR code with Expo Go
```

Create the test database once for the integration tests:

```bash
createdb -U chorewheel chorewheel_test     # or: docker compose exec db createdb -U chorewheel chorewheel_test
```

## Before you push

```bash
# API
cd api && npm run lint && npm run format:check && npm run typecheck && npm test

# Mobile
cd mobile && npm run lint && npm run format:check && npm run typecheck && npm test
```

If you changed screens, also run the browser smoke test (see the
[README](README.md#testing)). If you changed routes or schemas, regenerate the spec with
`cd api && npm run openapi` and commit `docs/openapi.yaml`.

CI runs all of this, plus the Playwright smoke test and a Docker build, on every pull
request.

## Conventions

- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/):
  `feat(api): …`, `fix(mobile): …`, `docs: …`, `test: …`, `ci: …`, `chore: …`. Scopes we
  use: `api`, `mobile`, `db`, `auth`, `domain`, `e2e`, `adr`, `seed`.
- **Code style** is enforced by ESLint and Prettier. Don't fight the formatter.
- **Business rules** go in `api/src/domain` (pure functions) or `api/src/services` (rules
  that need the database), never in route handlers or React components. Every rule change
  needs a test.
- **Database changes** are made in `api/src/db/schema.ts`, then `npm run db:generate`
  creates a new SQL migration. Never edit an applied migration.
- **Expo packages** are upgraded with `npx expo install <pkg>` so versions match the SDK.
- **Decisions** with lasting impact get an ADR in `docs/adr/`.
- **Changelog**: add a line under *Unreleased* in [CHANGELOG.md](CHANGELOG.md).

## Pull requests

1. Branch from `main` (`feat/rotation-anchor`, `fix/streak-timezone`).
2. Keep the change focused; split unrelated work.
3. Fill in the PR template, including how you tested.
4. A maintainer reviews; please respond to comments with follow-up commits rather than
   force-pushing over the review.
