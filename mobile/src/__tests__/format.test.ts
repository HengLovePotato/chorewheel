import {
  addDays,
  dayLabel,
  describeSchedule,
  formatDate,
  greeting,
  initials,
  points,
} from '@/lib/format';

describe('format helpers', () => {
  it('formats calendar dates without time-zone drift', () => {
    expect(formatDate('2026-12-06')).toBe('Sun 6 Dec');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('labels nearby days relative to today', () => {
    expect(dayLabel('2026-12-06', '2026-12-06')).toBe('Today');
    expect(dayLabel('2026-12-05', '2026-12-06')).toBe('Yesterday');
    expect(dayLabel('2026-12-07', '2026-12-06')).toBe('Tomorrow');
    expect(dayLabel('2026-12-09', '2026-12-06')).toBe('Wed 9 Dec');
  });

  it('describes schedules in plain words', () => {
    expect(describeSchedule('daily', [], '2026-12-01')).toBe('Every day');
    expect(describeSchedule('weekly', ['fri', 'tue'], '2026-12-01')).toBe('Tue & Fri');
    expect(describeSchedule('weekly', ['sat'], '2026-12-01')).toBe('Every Sat');
    expect(describeSchedule('weekly', ['mon', 'tue', 'wed', 'thu', 'fri'], '2026-12-01')).toBe(
      'Weekdays',
    );
    expect(describeSchedule('weekly', ['sun', 'sat'], '2026-12-01')).toBe('Weekends');
    expect(describeSchedule('weekly', ['mon', 'wed', 'fri'], '2026-12-01')).toBe('Mon, Wed & Fri');
    expect(describeSchedule('once', [], '2026-12-08')).toBe('Once, Tue 8 Dec');
  });

  it('builds initials and point labels', () => {
    expect(initials('Mei Tan')).toBe('MT');
    expect(initials('leo')).toBe('L');
    expect(initials('  ')).toBe('?');
    expect(points(1)).toBe('1 pt');
    expect(points(15)).toBe('15 pts');
  });

  it('greets by time of day', () => {
    expect(greeting(8)).toBe('Good morning');
    expect(greeting(14)).toBe('Good afternoon');
    expect(greeting(20)).toBe('Good evening');
  });
});
