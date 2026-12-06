# 0002. Derive rotations from the calendar and materialise tasks lazily

- Status: Accepted
- Date: 2026-12-06

## Context and problem statement

The core promise is fairness: "it's Leo's turn, not mine". A chore can repeat daily or on
chosen weekdays and rotate through several people. Children and parents look at different
date ranges at different times. How do we decide, and store, who does which occurrence?

## Decision drivers

- The same date must always map to the same person, no matter who looks first
- No background scheduler to operate or keep running
- History must survive edits to the chore
- Simple to test

## Considered options

1. **Calendar-derived rotation, lazily materialised**: assignee = `pool[n mod size]` where
   `n` is the number of occurrences since the start date; insert task rows on read with
   `ON CONFLICT DO NOTHING`.
2. **Stateful rotation pointer**: store "next person" on the chore and advance it when a
   task is generated or completed.
3. **Nightly job** that generates tomorrow's tasks.

## Decision outcome

Chosen option: **1**.

`domain/schedule.ts` computes occurrences and their index purely from the schedule and
the date; `ensureTasks()` inserts any missing rows for the requested range. The unique key
`(chore_id, due_on)` makes repeated or concurrent generation harmless. When a chore is
edited, only untouched upcoming tasks (`todo`, due today or later) are deleted and then
re-planned from the new definition.

### Consequences

- Good: deterministic and idempotent; slicing a range differently gives identical results
  (unit-tested).
- Good: no scheduler, no cron, nothing to monitor.
- Good: a missed day is real data (a `todo` row in the past), which streaks and "Catch up"
  use.
- Bad: changing the pool re-bases the rotation, so the next turn may not follow from the
  last person who actually did it. Acceptable for 0.1.0; a stored "rotation anchor" could
  fix it later.
- Bad: the first read of a long range does more work. Ranges are capped at 62 days.
