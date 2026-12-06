import { describe, expect, it } from 'vitest';
import {
  availablePoints,
  transitionRedemption,
  transitionTask,
} from '../../src/domain/workflow.js';
import { AppError } from '../../src/lib/errors.js';

const kid = { role: 'child' as const, isAssignee: true };
const sibling = { role: 'child' as const, isAssignee: false };
const parent = { role: 'parent' as const, isAssignee: false };

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    return e instanceof AppError ? e.code : 'unexpected';
  }
  return undefined;
}

describe('transitionTask', () => {
  it('sends a child’s completed task for review when approval is required', () => {
    expect(transitionTask('todo', 'complete', kid, true)).toEqual({
      status: 'submitted',
      awardPoints: false,
    });
  });

  it('approves immediately when no approval is required', () => {
    expect(transitionTask('todo', 'complete', kid, false)).toEqual({
      status: 'approved',
      awardPoints: true,
    });
  });

  it('approves immediately when a parent completes it', () => {
    expect(transitionTask('todo', 'complete', parent, true).status).toBe('approved');
  });

  it('lets parents approve or reject submitted tasks', () => {
    expect(transitionTask('submitted', 'approve', parent, true)).toEqual({
      status: 'approved',
      awardPoints: true,
    });
    expect(transitionTask('submitted', 'reject', parent, true).status).toBe('rejected');
  });

  it('lets a child redo a rejected task', () => {
    expect(transitionTask('rejected', 'complete', kid, true).status).toBe('submitted');
  });

  it('supports excusing and reopening', () => {
    expect(transitionTask('todo', 'excuse', parent, true).status).toBe('excused');
    expect(transitionTask('excused', 'reopen', parent, true).status).toBe('todo');
  });

  it('blocks siblings and children from reviewing', () => {
    expect(codeOf(() => transitionTask('todo', 'complete', sibling, true))).toBe('forbidden');
    expect(codeOf(() => transitionTask('submitted', 'approve', kid, true))).toBe('forbidden');
    expect(codeOf(() => transitionTask('todo', 'excuse', kid, true))).toBe('forbidden');
  });

  it.each([
    ['approved', 'complete'],
    ['approved', 'excuse'],
    ['todo', 'approve'],
    ['submitted', 'complete'],
    ['todo', 'reopen'],
  ] as const)('rejects %s → %s', (from, action) => {
    expect(codeOf(() => transitionTask(from, action, parent, true))).toBe('invalid_transition');
  });
});

describe('transitionRedemption', () => {
  it('debits points only on approval', () => {
    expect(
      transitionRedemption('requested', 'approve', { role: 'parent', isRequester: false }),
    ).toEqual({ status: 'approved', debitPoints: true });
    expect(
      transitionRedemption('requested', 'decline', { role: 'parent', isRequester: false })
        .debitPoints,
    ).toBe(false);
  });

  it('only lets the requester cancel', () => {
    expect(
      transitionRedemption('requested', 'cancel', { role: 'child', isRequester: true }).status,
    ).toBe('cancelled');
    expect(
      codeOf(() =>
        transitionRedemption('requested', 'cancel', { role: 'parent', isRequester: false }),
      ),
    ).toBe('forbidden');
  });

  it('keeps children from approving their own requests', () => {
    expect(
      codeOf(() =>
        transitionRedemption('requested', 'approve', { role: 'child', isRequester: true }),
      ),
    ).toBe('forbidden');
  });

  it('cannot decide twice', () => {
    expect(
      codeOf(() =>
        transitionRedemption('approved', 'decline', { role: 'parent', isRequester: false }),
      ),
    ).toBe('invalid_transition');
  });
});

describe('availablePoints', () => {
  it('reserves points for pending requests', () => {
    expect(availablePoints(100, [40, 25])).toBe(35);
    expect(availablePoints(10, [])).toBe(10);
  });
});
