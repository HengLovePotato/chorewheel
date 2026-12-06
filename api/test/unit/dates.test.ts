import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  eachDate,
  isIsoDate,
  isValidTimeZone,
  todayIn,
  weekdayIndex,
} from '../../src/lib/dates.js';

describe('dates', () => {
  it('validates ISO calendar dates', () => {
    expect(isIsoDate('2026-12-06')).toBe(true);
    expect(isIsoDate('2026-02-30')).toBe(false);
    expect(isIsoDate('06/12/2026')).toBe(false);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-03-01', -1)).toBe('2024-02-29');
  });

  it('counts days between dates regardless of DST', () => {
    expect(daysBetween('2026-03-01', '2026-04-01')).toBe(31);
    expect(daysBetween('2026-12-06', '2026-12-01')).toBe(-5);
  });

  it('uses Monday as weekday 0', () => {
    expect(weekdayIndex('2026-12-07')).toBe(0); // Monday
    expect(weekdayIndex('2026-12-06')).toBe(6); // Sunday
  });

  it('resolves today in the household time zone', () => {
    const instant = new Date('2026-12-05T20:30:00Z');
    expect(todayIn('UTC', instant)).toBe('2026-12-05');
    expect(todayIn('Asia/Kuala_Lumpur', instant)).toBe('2026-12-06');
    expect(todayIn('America/Los_Angeles', instant)).toBe('2026-12-05');
  });

  it('recognises valid time zones', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
  });

  it('lists every date in an inclusive range', () => {
    expect(eachDate('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});
