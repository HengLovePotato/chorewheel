import { and, asc, eq, gte, inArray, isNull, lte, sql, type SQL } from 'drizzle-orm';
import type { Database, Executor } from '../db/client.js';
import {
  choreAssignees,
  chores,
  households,
  members,
  pointsLedger,
  tasks,
  type TaskStatus,
} from '../db/schema.js';
import { planTasks } from '../domain/schedule.js';
import { transitionTask, type TaskAction } from '../domain/workflow.js';
import { daysBetween, todayIn } from '../lib/dates.js';
import { AppError, notFound } from '../lib/errors.js';
import { iso, type Actor, type MemberRef } from './types.js';

export const MAX_RANGE_DAYS = 62;

export interface TaskDto {
  id: string;
  choreId: string;
  title: string;
  assignee: MemberRef;
  dueOn: string;
  points: number;
  status: TaskStatus;
  note: string;
  requiresApproval: boolean;
  overdue: boolean;
  submittedAt: string | null;
  reviewedAt: string | null;
}

export interface TaskQuery {
  from: string;
  to: string;
  assigneeId?: string;
  status?: TaskStatus;
}

export async function householdToday(db: Executor, householdId: string): Promise<string> {
  const [h] = await db
    .select({ timezone: households.timezone })
    .from(households)
    .where(eq(households.id, householdId));
  if (!h) throw notFound('Household');
  return todayIn(h.timezone);
}

/**
 * Materialise task rows for every active chore occurrence in [from, to].
 * Idempotent: the (chore_id, due_on) unique key makes re-runs no-ops, and the
 * rotation is derived from the calendar so re-runs pick the same assignee.
 */
export async function ensureTasks(
  db: Executor,
  householdId: string,
  from: string,
  to: string,
): Promise<number> {
  const active = await db
    .select()
    .from(chores)
    .where(
      and(
        eq(chores.householdId, householdId),
        isNull(chores.archivedAt),
        lte(chores.startDate, to),
      ),
    );
  if (active.length === 0) return 0;

  const pools = await db
    .select()
    .from(choreAssignees)
    .where(
      inArray(
        choreAssignees.choreId,
        active.map((c) => c.id),
      ),
    )
    .orderBy(asc(choreAssignees.position));

  const rows = active.flatMap((chore) => {
    const pool = pools.filter((p) => p.choreId === chore.id).map((p) => p.memberId);
    return planTasks(chore, pool, from, to).map((t) => ({
      householdId,
      choreId: chore.id,
      assigneeId: t.assignee,
      dueOn: t.dueOn,
      points: chore.points,
    }));
  });
  if (rows.length === 0) return 0;
  const inserted = await db
    .insert(tasks)
    .values(rows)
    .onConflictDoNothing({ target: [tasks.choreId, tasks.dueOn] })
    .returning({ id: tasks.id });
  return inserted.length;
}

export class TaskService {
  constructor(private readonly db: Database) {}

  async list(actor: Actor, query: TaskQuery): Promise<{ today: string; tasks: TaskDto[] }> {
    if (query.to < query.from) {
      throw new AppError('validation_failed', '`to` must be on or after `from`', {
        to: 'Must be on or after from',
      });
    }
    if (daysBetween(query.from, query.to) > MAX_RANGE_DAYS) {
      throw new AppError('validation_failed', `Ranges are limited to ${MAX_RANGE_DAYS} days`, {
        to: `At most ${MAX_RANGE_DAYS} days after from`,
      });
    }
    const today = await householdToday(this.db, actor.householdId);
    await ensureTasks(this.db, actor.householdId, query.from, query.to);

    // Children only ever see their own list.
    const assigneeId = actor.role === 'child' ? actor.memberId : query.assigneeId;
    const conditions = [
      eq(tasks.householdId, actor.householdId),
      gte(tasks.dueOn, query.from),
      lte(tasks.dueOn, query.to),
    ];
    if (assigneeId) conditions.push(eq(tasks.assigneeId, assigneeId));
    if (query.status) conditions.push(eq(tasks.status, query.status));

    const rows = await this.selectTasks(and(...conditions)!);
    return { today, tasks: rows.map((r) => toDto(r, today)) };
  }

  async pendingReview(actor: Actor): Promise<TaskDto[]> {
    const today = await householdToday(this.db, actor.householdId);
    const rows = await this.selectTasks(
      and(eq(tasks.householdId, actor.householdId), eq(tasks.status, 'submitted'))!,
    );
    return rows.map((r) => toDto(r, today));
  }

  async act(actor: Actor, taskId: string, action: TaskAction, note?: string): Promise<TaskDto> {
    const today = await householdToday(this.db, actor.householdId);
    await this.db.transaction(async (tx) => {
      const [row] = await tx
        .select({ task: tasks, requiresApproval: chores.requiresApproval, title: chores.title })
        .from(tasks)
        .innerJoin(chores, eq(chores.id, tasks.choreId))
        .where(and(eq(tasks.id, taskId), eq(tasks.householdId, actor.householdId)))
        .for('update', { of: tasks });
      if (!row) throw notFound('Task');
      const { task } = row;

      if (action === 'complete' && task.dueOn > today) {
        throw new AppError('not_due_yet', 'This task is not due yet');
      }

      const next = transitionTask(
        task.status,
        action,
        { role: actor.role, isAssignee: task.assigneeId === actor.memberId },
        row.requiresApproval,
      );

      const now = new Date();
      const reviewed = action !== 'complete' || next.status === 'approved';
      await tx
        .update(tasks)
        .set({
          status: next.status,
          note: action === 'reject' ? (note ?? '') : action === 'complete' ? '' : task.note,
          submittedAt: action === 'complete' ? now : task.submittedAt,
          reviewedAt: reviewed ? now : null,
          reviewedBy: reviewed ? actor.memberId : null,
          updatedAt: now,
        })
        .where(eq(tasks.id, task.id));

      if (next.awardPoints) {
        await tx
          .insert(pointsLedger)
          .values({
            householdId: actor.householdId,
            memberId: task.assigneeId,
            delta: task.points,
            reason: `Chore: ${row.title}`,
            taskId: task.id,
          })
          .onConflictDoNothing({ target: pointsLedger.taskId });
      }
    });
    const [updated] = await this.selectTasks(eq(tasks.id, taskId));
    return toDto(updated!, today);
  }

  private selectTasks(where: SQL) {
    return this.db
      .select({
        task: tasks,
        title: chores.title,
        requiresApproval: chores.requiresApproval,
        assignee: { id: members.id, displayName: members.displayName, color: members.color },
      })
      .from(tasks)
      .innerJoin(chores, eq(chores.id, tasks.choreId))
      .innerJoin(members, eq(members.id, tasks.assigneeId))
      .where(where)
      .orderBy(asc(tasks.dueOn), sql`${tasks.status} = 'approved'`, asc(chores.title));
  }
}

type TaskRow = Awaited<ReturnType<TaskService['selectTasks']>>[number];

function toDto(row: TaskRow, today: string): TaskDto {
  const { task } = row;
  return {
    id: task.id,
    choreId: task.choreId,
    title: row.title,
    assignee: row.assignee,
    dueOn: task.dueOn,
    points: task.points,
    status: task.status,
    note: task.note,
    requiresApproval: row.requiresApproval,
    overdue: (task.status === 'todo' || task.status === 'rejected') && task.dueOn < today,
    submittedAt: iso(task.submittedAt),
    reviewedAt: iso(task.reviewedAt),
  };
}
