# 0004. Family-code + PIN sign-in for children, JWT bearer tokens

- Status: Accepted
- Date: 2026-12-06

## Context and problem statement

Parents have email addresses; most children using a chore chart don't, and shouldn't need
one. Children often share a family tablet. We need sign-in that a seven-year-old can manage
while keeping households isolated, and a session mechanism that works the same on native
and web clients.

## Decision drivers

- No email or personal data required for children
- Easy for parents to reset
- Stateless API, same mechanism on iOS, Android and web
- Removing a member should cut off access at once

## Considered options

1. **Family code + display name + 4-digit PIN** for children; email + password for parents;
   short-lived-ish JWTs.
2. Parent-generated QR code / magic link per child device.
3. Children share the parent's account and pick "who am I".
4. Server-side sessions with cookies.

## Decision outcome

Chosen option: **1**.

- Each household gets a random `WORD-1234` invite code. A child signs in with code, name
  (case-insensitive, unique within the household) and PIN. Parents set and reset PINs.
- PINs and passwords are hashed with bcrypt. Unknown accounts are compared against a dummy
  hash so response time doesn't reveal which names or emails exist.
- Sign-in endpoints are rate limited (10/minute/IP) because a 4-digit PIN has only 10 000
  combinations.
- The API issues HS256 JWTs (`sub`, `hid`, `role`, 7-day expiry). Every request re-loads the
  member, so deleting a member revokes their tokens immediately.
- The app stores the token in Expo SecureStore (Keychain/Keystore); the web build falls back
  to `localStorage`.

Option 2 needs camera/deep-link plumbing and a parent present for every new device. Option
3 lets any child act as any other. Option 4 is awkward for native clients.

### Consequences

- Good: children sign in in seconds; no personal data collected for them.
- Good: one auth mechanism everywhere; easy to test.
- Bad: a 4-digit PIN is weak on its own. It is acceptable because it also needs the family
  code and is rate limited, and because a child account can only touch that child's own
  chores and requests. The in-memory limiter is per instance; multi-instance deployments
  need a shared store.
- Bad: no refresh tokens or server-side revocation list in 0.1.0; tokens expire after
  `JWT_TTL`.
