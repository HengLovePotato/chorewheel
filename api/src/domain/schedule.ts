import { addDays, daysBetween, weekdayIndex } from '../lib/dates.js';
import type { RecurrenceKind } from '../db/schema.js';

/** Weekday bits, Monday first: Mon=1, Tue=2, Wed=4, Thu=8, Fri=16, Sat=32, Sun=64. */
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface ScheduleSpec {
  recurrence: RecurrenceKind;
  /** Bit mask, only used for weekly chores. */
  weekdays: number;
  startDate: string;
}

export interface Occurrence {
  dueOn: string;
  /** Zero-based number of this occurrence counted from the start date. */
  index: number;
}

export function weekdaysToMask(days: readonly Weekday[]): number {
  return days.reduce((mask, d) => mask | (1 << WEEKDAYS.indexOf(d)), 0);
}

export function maskToWeekdays(mask: number): Weekday[] {
  return WEEKDAYS.filter((_, i) => (mask & (1 << i)) !== 0);
}

function bitCount(mask: number): number {
  let n = 0;
  for (let m = mask & 127; m; m &= m - 1) n++;
  return n;
}

export function occursOn(spec: ScheduleSpec, date: string): boolean {
  if (date < spec.startDate) return false;
  switch (spec.recurrence) {
    case 'once':
      return date === spec.startDate;
    case 'daily':
      return true;
    case 'weekly':
      return (spec.weekdays & (1 << weekdayIndex(date))) !== 0;
  }
}

/** How many occurrences happen on or after the start date and strictly before `date`. */
export function occurrencesBefore(spec: ScheduleSpec, date: string): number {
  if (date <= spec.startDate) return 0;
  const days = daysBetween(spec.startDate, date);
  switch (spec.recurrence) {
    case 'once':
      return 1;
    case 'daily':
      return days;
    case 'weekly': {
      const fullWeeks = Math.floor(days / 7);
      let count = fullWeeks * bitCount(spec.weekdays);
      let cursor = addDays(spec.startDate, fullWeeks * 7);
      while (cursor < date) {
        if (occursOn(spec, cursor)) count++;
        cursor = addDays(cursor, 1);
      }
      return count;
    }
  }
}

/** Every occurrence of the chore within [from, to], inclusive. */
export function occurrencesBetween(spec: ScheduleSpec, from: string, to: string): Occurrence[] {
  const start = from < spec.startDate ? spec.startDate : from;
  if (start > to) return [];
  const out: Occurrence[] = [];
  let index = occurrencesBefore(spec, start);
  for (let d = start; d <= to; d = addDays(d, 1)) {
    if (occursOn(spec, d)) {
      out.push({ dueOn: d, index });
      index++;
      if (spec.recurrence === 'once') break;
    }
  }
  return out;
}

/**
 * Fair rotation: occurrence n goes to pool[n mod size]. Because the index is
 * derived from the calendar, the same date always maps to the same person no
 * matter when (or how often) tasks are generated.
 */
export function assigneeFor<T>(pool: readonly T[], index: number): T {
  if (pool.length === 0) throw new Error('Rotation pool is empty');
  return pool[index % pool.length] as T;
}

export function planTasks<T>(
  spec: ScheduleSpec,
  pool: readonly T[],
  from: string,
  to: string,
): Array<{ dueOn: string; assignee: T }> {
  if (pool.length === 0) return [];
  return occurrencesBetween(spec, from, to).map((o) => ({
    dueOn: o.dueOn,
    assignee: assigneeFor(pool, o.index),
  }));
}
