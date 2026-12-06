# Architecture decision records

We record decisions that are hard to reverse or that a newcomer would ask "why?" about,
using the [MADR](https://adr.github.io/madr/) template. Each record is short: the context,
the options we weighed, what we chose and what it costs us.

| ADR | Title | Status |
| --- | --- | --- |
| [0001](0001-expo-fastify-drizzle-postgres.md) | Expo mobile app with a Fastify + Drizzle API on PostgreSQL | Accepted |
| [0002](0002-calendar-derived-rotation.md) | Derive rotations from the calendar and materialise tasks lazily | Accepted |
| [0003](0003-append-only-points-ledger.md) | Append-only points ledger with reservations for pending rewards | Accepted |
| [0004](0004-kid-pin-sign-in-and-jwt.md) | Family-code + PIN sign-in for children, JWT bearer tokens | Accepted |

## Adding a record

1. Copy the most recent ADR, number it sequentially and give it a short, specific title.
2. Fill in context, options, decision and consequences. Keep it to a page.
3. Open a pull request; the ADR is accepted when it merges.
4. To change a decision, write a new ADR that supersedes the old one and update the old
   one's status. Never rewrite history.
