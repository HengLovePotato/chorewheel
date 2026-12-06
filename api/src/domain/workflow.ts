import { AppError } from '../lib/errors.js';
import type { MemberRole, RedemptionStatus, TaskStatus } from '../db/schema.js';

export type TaskAction = 'complete' | 'approve' | 'reject' | 'excuse' | 'reopen';

export interface TaskActor {
  role: MemberRole;
  /** True when the actor is the member the task is assigned to. */
  isAssignee: boolean;
}

export interface TaskTransition {
  status: TaskStatus;
  /** True when this transition should credit the task's points to the assignee. */
  awardPoints: boolean;
}

/**
 * The task state machine.
 *
 *   todo ──complete──▶ submitted ──approve──▶ approved
 *     │  (no approval      │  ╲
 *     │   needed, or       │   reject──▶ rejected ──complete──▶ submitted
 *     │   done by parent)  │
 *     └──────────────▶ approved
 *   todo | submitted | rejected ──excuse──▶ excused ──reopen──▶ todo
 */
const allowedFrom: Record<TaskAction, readonly TaskStatus[]> = {
  complete: ['todo', 'rejected'],
  approve: ['submitted'],
  reject: ['submitted'],
  excuse: ['todo', 'submitted', 'rejected'],
  reopen: ['excused'],
};

export function transitionTask(
  current: TaskStatus,
  action: TaskAction,
  actor: TaskActor,
  requiresApproval: boolean,
): TaskTransition {
  const isParent = actor.role === 'parent';

  if (action === 'complete') {
    if (!isParent && !actor.isAssignee) {
      throw new AppError(
        'forbidden',
        'Only the assigned member or a parent can complete this task',
      );
    }
  } else if (!isParent) {
    throw new AppError('forbidden', 'Only parents can review tasks');
  }

  if (!allowedFrom[action].includes(current)) {
    throw new AppError('invalid_transition', `Cannot ${action} a task that is ${current}`);
  }

  switch (action) {
    case 'complete':
      return isParent || !requiresApproval
        ? { status: 'approved', awardPoints: true }
        : { status: 'submitted', awardPoints: false };
    case 'approve':
      return { status: 'approved', awardPoints: true };
    case 'reject':
      return { status: 'rejected', awardPoints: false };
    case 'excuse':
      return { status: 'excused', awardPoints: false };
    case 'reopen':
      return { status: 'todo', awardPoints: false };
  }
}

export type RedemptionAction = 'approve' | 'decline' | 'cancel';

export interface RedemptionActor {
  role: MemberRole;
  isRequester: boolean;
}

export function transitionRedemption(
  current: RedemptionStatus,
  action: RedemptionAction,
  actor: RedemptionActor,
): { status: RedemptionStatus; debitPoints: boolean } {
  if (action === 'cancel') {
    if (!actor.isRequester) {
      throw new AppError('forbidden', 'Only the member who asked can cancel this request');
    }
  } else if (actor.role !== 'parent') {
    throw new AppError('forbidden', 'Only parents can decide on reward requests');
  }
  if (current !== 'requested') {
    throw new AppError('invalid_transition', `Cannot ${action} a request that is ${current}`);
  }
  switch (action) {
    case 'approve':
      return { status: 'approved', debitPoints: true };
    case 'decline':
      return { status: 'declined', debitPoints: false };
    case 'cancel':
      return { status: 'cancelled', debitPoints: false };
  }
}

/** Points a member can still spend: balance minus rewards already asked for. */
export function availablePoints(balance: number, pendingCosts: readonly number[]): number {
  return balance - pendingCosts.reduce((sum, c) => sum + c, 0);
}
