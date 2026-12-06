import type { ChoreInput, Recurrence, Weekday } from '@/api/types';

export interface ChoreDraft {
  title: string;
  description: string;
  points: string;
  recurrence: Recurrence;
  weekdays: Weekday[];
  requiresApproval: boolean;
  assigneeIds: string[];
}

/** Client-side checks that mirror the API's rules, for instant feedback. */
export function validateChore(draft: ChoreDraft): {
  errors: Record<string, string>;
  input: ChoreInput | null;
} {
  const errors: Record<string, string> = {};
  const title = draft.title.trim();
  const pts = Number(draft.points);
  if (!title) errors.title = 'Give the chore a name';
  else if (title.length > 80) errors.title = 'Keep it under 80 characters';
  if (!Number.isInteger(pts) || pts < 1 || pts > 1000) errors.points = 'Use 1 to 1000 points';
  if (draft.recurrence === 'weekly' && draft.weekdays.length === 0) {
    errors.weekdays = 'Pick at least one day';
  }
  if (draft.assigneeIds.length === 0) errors.assigneeIds = 'Pick at least one person';
  if (Object.keys(errors).length > 0) return { errors, input: null };
  return {
    errors,
    input: {
      title,
      description: draft.description.trim(),
      points: pts,
      recurrence: draft.recurrence,
      weekdays: draft.recurrence === 'weekly' ? draft.weekdays : [],
      requiresApproval: draft.requiresApproval,
      assigneeIds: draft.assigneeIds,
    },
  };
}

export const isValidPin = (pin: string) => /^\d{4}$/.test(pin);
