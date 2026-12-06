# API reference

Base URL (local): `http://localhost:4000` · Versioned prefix: `/api/v1`

The machine-readable contract is [openapi.yaml](openapi.yaml) (OpenAPI 3.1). It is
generated from the same Zod schemas the server validates with (`cd api && npm run openapi`),
and a unit test fails if the committed file is out of date. Outside production the API also
serves Swagger UI at [`/docs`](http://localhost:4000/docs).

## Authentication

Sign in to get a JWT, then send it on every other request:

```http
Authorization: Bearer <token>
```

Tokens last 7 days by default (`JWT_TTL`). The member is re-loaded on every request, so a
removed member's token stops working immediately. Sign-in routes are rate limited to 10
attempts per minute per IP.

## Errors

All errors share one shape:

```json
{
  "error": {
    "code": "validation_failed",
    "message": "Some fields need attention",
    "fields": { "title": "Required", "points": "Too small: expected number to be >=1" }
  }
}
```

| Status | `code` | When |
| --- | --- | --- |
| 400 | `validation_failed` | Body, query or params failed validation (see `fields`) |
| 401 | `unauthorized` | Missing, invalid or expired token |
| 401 | `invalid_credentials` | Wrong email/password or family code/name/PIN |
| 403 | `forbidden` | Signed in, but your role can't do this (e.g. a child approving) |
| 404 | `not_found` | Doesn't exist **or belongs to another household** |
| 409 | `conflict` | Duplicate email or member name; removing yourself |
| 409 | `invalid_transition` | The task or request isn't in a state that allows this action |
| 422 | `not_due_yet` | Completing a task dated in the future |
| 422 | `insufficient_points` | Asking for (or approving) a reward without enough available points |
| 429 | `rate_limited` | Too many sign-in attempts |

## Endpoints

| Method | Path | Who | Description |
| --- | --- | --- | --- |
| GET | `/healthz` | anyone | Liveness + database check |
| POST | `/api/v1/auth/signup` | anyone | Create a household and its first parent |
| POST | `/api/v1/auth/login` | anyone | Parent sign-in (email + password) |
| POST | `/api/v1/auth/kid-login` | anyone | Child sign-in (family code + name + 4-digit PIN) |
| GET | `/api/v1/me` | member | Current member and household |
| GET | `/api/v1/household` | member | Household + every member's balance, available points, streak, today's progress |
| POST | `/api/v1/members` | parent | Add a child (`pin`) or co-parent (`email`, `password`) |
| PATCH | `/api/v1/members/{id}` | parent, or self | Rename / recolour; only parents can reset a child's PIN |
| DELETE | `/api/v1/members/{id}` | parent | Remove a member (not yourself) |
| GET | `/api/v1/members/{id}/ledger` | parent, or self | Points history (latest 50) |
| GET | `/api/v1/chores` | member | Active chores with rotation order |
| POST | `/api/v1/chores` | parent | Create a chore |
| GET | `/api/v1/chores/{id}` | member | One chore |
| PATCH | `/api/v1/chores/{id}` | parent | Edit; untouched upcoming tasks are re-planned |
| DELETE | `/api/v1/chores/{id}` | parent | Archive (history kept) |
| GET | `/api/v1/tasks?from&to[&assigneeId][&status]` | member | Tasks in a date range (≤ 62 days); generates missing ones. Children only get their own. |
| POST | `/api/v1/tasks/{id}/complete` | assignee or parent | Mark done → `submitted`, or `approved` if no approval needed / done by a parent |
| POST | `/api/v1/tasks/{id}/approve` | parent | `submitted` → `approved`, credits points |
| POST | `/api/v1/tasks/{id}/reject` | parent | `submitted` → `rejected` with `{ "note" }` |
| POST | `/api/v1/tasks/{id}/excuse` | parent | Excuse (doesn't count against streaks) |
| POST | `/api/v1/tasks/{id}/reopen` | parent | Undo an excuse |
| GET | `/api/v1/approvals` | parent | Submitted tasks + pending reward requests |
| GET | `/api/v1/rewards` | member | Reward shop, cheapest first |
| POST | `/api/v1/rewards` | parent | Add a reward |
| PATCH | `/api/v1/rewards/{id}` | parent | Edit a reward |
| DELETE | `/api/v1/rewards/{id}` | parent | Retire a reward |
| POST | `/api/v1/rewards/{id}/redeem` | child | Ask for a reward; reserves the points |
| GET | `/api/v1/redemptions[?status]` | member | Requests, newest first (children: own only) |
| POST | `/api/v1/redemptions/{id}/approve` | parent | Approve and deduct the points |
| POST | `/api/v1/redemptions/{id}/decline` | parent | Decline; reserved points are released |
| POST | `/api/v1/redemptions/{id}/cancel` | the child who asked | Withdraw a pending request |

## Walkthrough with curl

These use the demo data (`npm run db:seed`).

```bash
API=http://localhost:4000/api/v1

# 1. A child signs in
KID=$(curl -s -X POST $API/auth/kid-login -H 'content-type: application/json' \
  -d '{"inviteCode":"MAPLE-2026","displayName":"Sofia","pin":"2222"}' | jq -r .token)

# 2. Today's list (the server works out "today" in the family's time zone)
TODAY=$(curl -s $API/household -H "authorization: Bearer $KID" | jq -r .household.today)
curl -s "$API/tasks?from=$TODAY&to=$TODAY" -H "authorization: Bearer $KID" | jq '.tasks[] | {id, title, status}'

# 3. Mark one done
curl -s -X POST $API/tasks/<task-id>/complete -H "authorization: Bearer $KID" | jq .status   # "submitted"

# 4. A parent approves it
MUM=$(curl -s -X POST $API/auth/login -H 'content-type: application/json' \
  -d '{"email":"mei@chorewheel.test","password":"chorewheel123"}' | jq -r .token)
curl -s $API/approvals -H "authorization: Bearer $MUM" | jq '.tasks[] | {id, title, assignee: .assignee.displayName}'
curl -s -X POST $API/tasks/<task-id>/approve -H "authorization: Bearer $MUM" | jq .status    # "approved"
```

### Example: create a weekly rotating chore

```http
POST /api/v1/chores
Authorization: Bearer <parent token>
Content-Type: application/json

{
  "title": "Take out the recycling",
  "points": 15,
  "recurrence": "weekly",
  "weekdays": ["tue", "fri"],
  "requiresApproval": true,
  "assigneeIds": ["<ethan-id>", "<leo-id>"]
}
```

`201 Created` returns the chore with `assignees` in rotation order. Tuesday goes to Ethan,
Friday to Leo, the next Tuesday to Ethan, and so on.
