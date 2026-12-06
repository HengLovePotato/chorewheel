import type { Recurrence, TaskStatus, Weekday } from '@/api/types';

export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const SHORT: Record<Weekday, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const weekdayShort = (d: Weekday) => SHORT[d];

const toUtc = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function addDays(date: string, days: number): string {
  return new Date(toUtc(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export function formatDate(date: string): string {
  const d = new Date(toUtc(date));
  const weekday = WEEKDAYS[(d.getUTCDay() + 6) % 7] as Weekday;
  return `${SHORT[weekday]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "Today", "Yesterday", "Tomorrow" or "Mon 7 Dec". */
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return formatDate(date);
}

export function describeSchedule(
  recurrence: Recurrence,
  weekdays: Weekday[],
  startDate: string,
): string {
  if (recurrence === 'daily') return 'Every day';
  if (recurrence === 'once') return `Once, ${formatDate(startDate)}`;
  const sorted = WEEKDAYS.filter((d) => weekdays.includes(d));
  if (sorted.length === 7) return 'Every day';
  if (sorted.length === 5 && !sorted.includes('sat') && !sorted.includes('sun')) {
    return 'Weekdays';
  }
  if (sorted.length === 2 && sorted.includes('sat') && sorted.includes('sun')) return 'Weekends';
  const names = sorted.map((d) => SHORT[d]);
  if (names.length === 1) return `Every ${names[0]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export const points = (n: number) => `${n} ${Math.abs(n) === 1 ? 'pt' : 'pts'}`;

export const statusLabel: Record<TaskStatus, string> = {
  todo: 'To do',
  submitted: 'Waiting for approval',
  approved: 'Done',
  rejected: 'Needs another go',
  excused: 'Excused',
};

export function greeting(hour: number): string {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
