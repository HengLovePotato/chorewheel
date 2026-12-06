import { addDays } from '../lib/dates.js';
import type { TaskStatus } from '../db/schema.js';

export interface StreakResult {
  current: number;
  best: number;
}

type DayOutcome = 'done' | 'missed' | 'neutral';

/**
 * A day is "done" when the member had at least one task that wasn't excused
 * and every such task was approved or submitted for review. Days with no tasks
 * (or only excused ones) are neutral: they neither extend nor break a streak.
 * Today is still in progress, so an unfinished today is neutral too.
 */
export function classifyDay(statuses: readonly TaskStatus[], isToday: boolean): DayOutcome {
  const relevant = statuses.filter((s) => s !== 'excused');
  if (relevant.length === 0) return 'neutral';
  const allDone = relevant.every((s) => s === 'approved' || s === 'submitted');
  if (allDone) return 'done';
  return isToday ? 'neutral' : 'missed';
}

/**
 * @param byDay task statuses keyed by due date (YYYY-MM-DD)
 * @param today the household's current date
 * @param windowStart earliest date to consider
 */
export function computeStreak(
  byDay: ReadonlyMap<string, readonly TaskStatus[]>,
  today: string,
  windowStart: string,
): StreakResult {
  let best = 0;
  let run = 0;
  for (let d = windowStart; d <= today; d = addDays(d, 1)) {
    const outcome = classifyDay(byDay.get(d) ?? [], d === today);
    if (outcome === 'done') {
      run++;
      best = Math.max(best, run);
    } else if (outcome === 'missed') {
      run = 0;
    }
  }
  // `run` is the streak still alive at the end of the window, i.e. the current one.
  return { current: run, best };
}
