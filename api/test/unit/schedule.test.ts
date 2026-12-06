import { describe, expect, it } from 'vitest';
import {
  assigneeFor,
  maskToWeekdays,
  occurrencesBefore,
  occurrencesBetween,
  occursOn,
  planTasks,
  weekdaysToMask,
  type ScheduleSpec,
} from '../../src/domain/schedule.js';
import { addDays, eachDate } from '../../src/lib/dates.js';

const daily: ScheduleSpec = { recurrence: 'daily', weekdays: 0, startDate: '2026-12-01' };
const tueFri: ScheduleSpec = {
  recurrence: 'weekly',
  weekdays: weekdaysToMask(['tue', 'fri']),
  startDate: '2026-12-01', // a Tuesday
};
const once: ScheduleSpec = { recurrence: 'once', weekdays: 0, startDate: '2026-12-10' };

describe('weekday masks', () => {
  it('round-trips weekday names', () => {
    expect(weekdaysToMask(['mon'])).toBe(1);
    expect(weekdaysToMask(['sun'])).toBe(64);
    expect(maskToWeekdays(weekdaysToMask(['fri', 'tue']))).toEqual(['tue', 'fri']);
  });
});

describe('occursOn', () => {
  it('never occurs before the start date', () => {
    expect(occursOn(daily, '2026-11-30')).toBe(false);
    expect(occursOn(daily, '2026-12-01')).toBe(true);
  });

  it('matches only the selected weekdays', () => {
    expect(occursOn(tueFri, '2026-12-01')).toBe(true); // Tue
    expect(occursOn(tueFri, '2026-12-02')).toBe(false); // Wed
    expect(occursOn(tueFri, '2026-12-04')).toBe(true); // Fri
  });

  it('happens exactly once for one-off chores', () => {
    expect(occursOn(once, '2026-12-10')).toBe(true);
    expect(occursOn(once, '2026-12-11')).toBe(false);
  });
});

describe('occurrencesBefore', () => {
  it('counts daily occurrences', () => {
    expect(occurrencesBefore(daily, '2026-12-01')).toBe(0);
    expect(occurrencesBefore(daily, '2026-12-11')).toBe(10);
  });

  it('agrees with a brute-force count for weekly chores', () => {
    for (let offset = 0; offset < 60; offset++) {
      const date = addDays(tueFri.startDate, offset);
      const brute = eachDate(tueFri.startDate, addDays(date, -1)).filter((d) =>
        occursOn(tueFri, d),
      ).length;
      expect(occurrencesBefore(tueFri, date)).toBe(offset === 0 ? 0 : brute);
    }
  });
});

describe('occurrencesBetween', () => {
  it('clips the range to the start date', () => {
    const list = occurrencesBetween(daily, '2026-11-28', '2026-12-03');
    expect(list.map((o) => o.dueOn)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(list.map((o) => o.index)).toEqual([0, 1, 2]);
  });

  it('numbers weekly occurrences continuously across windows', () => {
    const second = occurrencesBetween(tueFri, '2026-12-08', '2026-12-12');
    expect(second).toEqual([
      { dueOn: '2026-12-08', index: 2 },
      { dueOn: '2026-12-11', index: 3 },
    ]);
  });

  it('returns nothing for an empty or earlier range', () => {
    expect(occurrencesBetween(once, '2026-12-11', '2026-12-20')).toEqual([]);
    expect(occurrencesBetween(daily, '2026-11-01', '2026-11-30')).toEqual([]);
  });
});

describe('rotation', () => {
  it('cycles through the pool in order', () => {
    const pool = ['ava', 'ben', 'cy'];
    expect([0, 1, 2, 3, 4].map((i) => assigneeFor(pool, i))).toEqual([
      'ava',
      'ben',
      'cy',
      'ava',
      'ben',
    ]);
  });

  it('is stable no matter how the window is sliced', () => {
    const pool = ['ava', 'ben', 'cy'];
    const whole = planTasks(tueFri, pool, '2026-12-01', '2026-12-31');
    const sliced = [
      ...planTasks(tueFri, pool, '2026-12-01', '2026-12-10'),
      ...planTasks(tueFri, pool, '2026-12-11', '2026-12-31'),
    ];
    expect(sliced).toEqual(whole);
    expect(whole.slice(0, 4).map((t) => t.assignee)).toEqual(['ava', 'ben', 'cy', 'ava']);
  });

  it('plans nothing when nobody is in the rotation', () => {
    expect(planTasks(daily, [], '2026-12-01', '2026-12-05')).toEqual([]);
    expect(() => assigneeFor([], 0)).toThrow();
  });
});
