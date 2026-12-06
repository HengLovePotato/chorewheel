# 0003. Append-only points ledger with reservations for pending rewards

- Status: Accepted
- Date: 2026-12-06

## Context and problem statement

Children earn points for approved chores and spend them on rewards a parent approves.
Points are emotionally important ("I had 120!"), so they must be explainable and must
never go negative or be double-counted, even when a child taps a button twice or two
devices act at once.

## Decision drivers

- Every balance must be explainable line by line
- No double credit for one task, no double debit for one request
- A child must not be able to request more than they have, including concurrently
- Parents decide on requests later, possibly after more points were earned

## Considered options

1. **Append-only ledger** (`points_ledger`), balance = `SUM(delta)`, pending requests reserve
   points without writing to the ledger.
2. **Balance column** on `members`, updated in place.
3. Ledger plus a cached balance column.

## Decision outcome

Chosen option: **1**.

- Approving a task inserts `+points` with `task_id` **unique**; approving a request inserts
  `−cost` with `redemption_id` **unique**. Retries can't double-apply.
- `available = balance − Σ cost of requested redemptions`. A new request is accepted only if
  `available ≥ cost`.
- `RewardService.redeem` locks the member row (`SELECT … FOR UPDATE`) before reading the
  balance, so concurrent requests are serialised. An integration test fires five requests
  at once and checks that exactly one succeeds.
- Approving re-checks the balance under the same lock before debiting.

### Consequences

- Good: the points history screen is just the ledger; nothing to reconcile.
- Good: correctness is enforced by constraints and locks, not by careful clients.
- Bad: balances are computed with `SUM` on read. Fine at household scale; a cached column
  (option 3) can be added later without changing the model.
- Bad: corrections need a compensating entry rather than an edit (intentional).
