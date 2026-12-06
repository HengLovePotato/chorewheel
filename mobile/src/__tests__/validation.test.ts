import { isValidPin, validateChore, type ChoreDraft } from '@/lib/validation';

const draft: ChoreDraft = {
  title: '  Feed the cat ',
  description: '',
  points: '5',
  recurrence: 'daily',
  weekdays: ['mon'],
  requiresApproval: false,
  assigneeIds: ['a'],
};

describe('validateChore', () => {
  it('produces a clean API payload', () => {
    const { errors, input } = validateChore(draft);
    expect(errors).toEqual({});
    expect(input).toEqual({
      title: 'Feed the cat',
      description: '',
      points: 5,
      recurrence: 'daily',
      weekdays: [],
      requiresApproval: false,
      assigneeIds: ['a'],
    });
  });

  it('flags every problem at once', () => {
    const { errors, input } = validateChore({
      ...draft,
      title: ' ',
      points: '0',
      recurrence: 'weekly',
      weekdays: [],
      assigneeIds: [],
    });
    expect(input).toBeNull();
    expect(Object.keys(errors).sort()).toEqual(['assigneeIds', 'points', 'title', 'weekdays']);
  });

  it('checks PINs', () => {
    expect(isValidPin('0420')).toBe(true);
    expect(isValidPin('42')).toBe(false);
    expect(isValidPin('abcd')).toBe(false);
  });
});
