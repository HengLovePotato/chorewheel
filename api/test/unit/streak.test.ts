import { describe, expect, it } from 'vitest';
import { classifyDay, computeStreak } from '../../src/domain/streak.js';
import type { TaskStatus } from '../../src/db/schema.js';

const days = (entries: Record<string, TaskStatus[]>) => new Map(Object.entries(entries));

describe('classifyDay', () => {
  it('counts submitted work as done', () => {
    expect(classifyDay(['approved', 'submitted'], false)).toBe('done');
  });
  it('ignores excused tasks', () => {
    expect(classifyDay(['excused'], false)).toBe('neutral');
    expect(classifyDay(['excused', 'approved'], false)).toBe('done');
  });
  it('treats an unfinished today as still in progress', () => {
    expect(classifyDay(['todo'], true)).toBe('neutral');
    expect(classifyDay(['todo'], false)).toBe('missed');
    expect(classifyDay(['rejected'], false)).toBe('missed');
  });
});

describe('computeStreak', () => {
  it('counts consecutive completed days up to today', () => {
    const result = computeStreak(
      days({
        '2026-12-01': ['todo'],
        '2026-12-02': ['approved'],
        '2026-12-03': ['approved', 'approved'],
        '2026-12-04': ['submitted'],
      }),
      '2026-12-04',
      '2026-12-01',
    );
    expect(result).toEqual({ current: 3, best: 3 });
  });

  it('skips days with no chores without breaking the streak', () => {
    const result = computeStreak(
      days({ '2026-12-01': ['approved'], '2026-12-03': ['approved'] }),
      '2026-12-04',
      '2026-12-01',
    );
    expect(result).toEqual({ current: 2, best: 2 });
  });

  it('keeps the streak alive while today is unfinished', () => {
    const result = computeStreak(
      days({ '2026-12-03': ['approved'], '2026-12-04': ['todo'] }),
      '2026-12-04',
      '2026-12-01',
    );
    expect(result.current).toBe(1);
  });

  it('resets after a missed day but remembers the best run', () => {
    const result = computeStreak(
      days({
        '2026-12-01': ['approved'],
        '2026-12-02': ['approved'],
        '2026-12-03': ['approved'],
        '2026-12-04': ['todo'],
        '2026-12-05': ['approved'],
      }),
      '2026-12-05',
      '2026-12-01',
    );
    expect(result).toEqual({ current: 1, best: 3 });
  });

  it('is zero with no history', () => {
    expect(computeStreak(new Map(), '2026-12-05', '2026-11-01')).toEqual({ current: 0, best: 0 });
  });
});
