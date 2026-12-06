# Security policy

## Supported versions

| Version | Supported |
| --- | --- |
| 0.1.x | ✅ |

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Use GitHub's
[private vulnerability reporting](https://github.com/YOUR-USERNAME/chorewheel/security/advisories/new)
instead. Include what you found, how to reproduce it and the impact you expect. You should
hear back within a few days; once a fix is ready we'll credit you in the release notes
unless you'd rather stay anonymous.

## How Chorewheel protects data

Chorewheel holds information about children, so we keep what we collect small and protect
what we hold.

- **Minimal data.** Children have a display name, a colour and a PIN — no email, birthday or
  photo.
- **Credentials.** Passwords and PINs are hashed with bcrypt; plaintext is never stored or
  logged (the logger redacts `authorization`, `password` and `pin`).
- **Sign-in hardening.** Sign-in routes are rate limited (10 per minute per IP). Unknown
  accounts are checked against a dummy hash so timing doesn't reveal which emails or names
  exist. Errors don't say which part of the credentials was wrong.
- **Sessions.** Signed JWTs with an expiry (`JWT_TTL`, default 7 days). The member is
  re-loaded on every request, so removed members lose access immediately. On phones the
  token lives in the OS keychain/keystore via Expo SecureStore.
- **Isolation.** Every query is scoped to the caller's household; ids from another household
  return `404`. Parent-only actions are enforced server-side, and children can only see and
  act on their own tasks, requests and points history.
- **Integrity.** Database constraints back the business rules (one credit per task, one
  debit per request, valid ranges), and row locks prevent double-spending under concurrent
  requests.
- **Configuration.** Secrets come only from environment variables. `.env` files are
  git-ignored; `.env.example` files contain placeholders only. The API refuses to start
  with a `JWT_SECRET` shorter than 32 characters. CORS is an explicit allow-list.

## Known limitations

- A 4-digit PIN is a low-entropy secret; it is only usable together with the family code
  and is rate limited, but treat the family code as private.
- The rate limiter is in-memory and per process.
- The web build stores the token in `localStorage`.
- No refresh tokens or server-side token revocation list yet.

## Deploying safely

- Serve the API over HTTPS only and set `NODE_ENV=production` (this also disables Swagger UI).
- Generate a long random `JWT_SECRET` (e.g. `openssl rand -base64 48`) and keep it out of
  source control.
- Set `CORS_ORIGINS` to the exact origins of your web app.
- Use a managed PostgreSQL with encrypted storage and backups; don't expose port 5432
  publicly.
- Keep dependencies current (Dependabot is configured for npm, Docker and Actions).
