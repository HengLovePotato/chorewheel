import { and, asc, eq, gte, inArray, isNull } from 'drizzle-orm';
import type { Database, Executor } from '../db/client.js';
import {
  choreAssignees,
  chores,
  members,
  tasks,
  type Chore,
  type RecurrenceKind,
} from '../db/schema.js';
import { maskToWeekdays, weekdaysToMask, type Weekday } from '../domain/schedule.js';
import { AppError, notFound } from '../lib/errors.js';
import { householdToday } from './task.service.js';
import { assertParent, type Actor, type MemberRef } from './types.js';

export interface ChoreInput {
  title: string;
  description?: string;
  points: number;
  recurrence: RecurrenceKind;
  weekdays?: Weekday[];
  startDate?: string;
  requiresApproval?: boolean;
  assigneeIds: string[];
}

export interface ChoreDto {
  id: string;
  title: string;
  description: string;
  points: number;
  recurrence: RecurrenceKind;
  weekdays: Weekday[];
  startDate: string;
  requiresApproval: boolean;
  assignees: MemberRef[];
  createdAt: string;
}

export class ChoreService {
  constructor(private readonly db: Database) {}

  async list(actor: Actor): Promise<ChoreDto[]> {
    const rows = await this.db
      .select()
      .from(chores)
      .where(and(eq(chores.householdId, actor.householdId), isNull(chores.archivedAt)))
      .orderBy(asc(chores.title));
    return this.withAssignees(this.db, rows);
  }

  async get(actor: Actor, id: string): Promise<ChoreDto> {
    const chore = await this.load(this.db, actor, id);
    const [dto] = await this.withAssignees(this.db, [chore]);
    return dto!;
  }

  async create(actor: Actor, input: ChoreInput): Promise<ChoreDto> {
    assertParent(actor, 'Only parents can create chores');
    const today = await householdToday(this.db, actor.householdId);
    const values = normaliseSchedule(input, today);
    return this.db.transaction(async (tx) => {
      await assertMembersInHousehold(tx, actor.householdId, input.assigneeIds);
      const [chore] = await tx
        .insert(chores)
        .values({
          householdId: actor.householdId,
          title: input.title.trim(),
          description: input.description?.trim() ?? '',
          points: input.points,
          requiresApproval: input.requiresApproval ?? true,
          createdBy: actor.memberId,
          ...values,
        })
        .returning();
      await replacePool(tx, chore!.id, input.assigneeIds);
      const [dto] = await this.withAssignees(tx, [chore!]);
      return dto!;
    });
  }

  async update(actor: Actor, id: string, patch: Partial<ChoreInput>): Promise<ChoreDto> {
    assertParent(actor, 'Only parents can edit chores');
    const today = await householdToday(this.db, actor.householdId);
    return this.db.transaction(async (tx) => {
      const current = await this.load(tx, actor, id);
      const merged: ChoreInput = {
        title: patch.title ?? current.title,
        description: patch.description ?? current.description,
        points: patch.points ?? current.points,
        recurrence: patch.recurrence ?? current.recurrence,
        weekdays: patch.weekdays ?? maskToWeekdays(current.weekdays),
        startDate: patch.startDate ?? current.startDate,
        requiresApproval: patch.requiresApproval ?? current.requiresApproval,
        assigneeIds: patch.assigneeIds ?? [],
      };
      const schedule = normaliseSchedule(merged, today, current.startDate);
      const [updated] = await tx
        .update(chores)
        .set({
          title: merged.title.trim(),
          description: merged.description?.trim() ?? '',
          points: merged.points,
          requiresApproval: merged.requiresApproval,
          ...schedule,
          updatedAt: new Date(),
        })
        .where(eq(chores.id, id))
        .returning();
      if (patch.assigneeIds) {
        await assertMembersInHousehold(tx, actor.householdId, patch.assigneeIds);
        await replacePool(tx, id, patch.assigneeIds);
      }
      // Untouched upcoming tasks are regenerated from the new definition on next read.
      await dropUpcomingTodos(tx, id, today);
      const [dto] = await this.withAssignees(tx, [updated!]);
      return dto!;
    });
  }

  async archive(actor: Actor, id: string): Promise<void> {
    assertParent(actor, 'Only parents can remove chores');
    const today = await householdToday(this.db, actor.householdId);
    await this.db.transaction(async (tx) => {
      await this.load(tx, actor, id);
      await tx.update(chores).set({ archivedAt: new Date() }).where(eq(chores.id, id));
      await dropUpcomingTodos(tx, id, today);
    });
  }

  private async load(db: Executor, actor: Actor, id: string): Promise<Chore> {
    const [chore] = await db
      .select()
      .from(chores)
      .where(
        and(
          eq(chores.id, id),
          eq(chores.householdId, actor.householdId),
          isNull(chores.archivedAt),
        ),
      );
    if (!chore) throw notFound('Chore');
    return chore;
  }

  private async withAssignees(db: Executor, rows: Chore[]): Promise<ChoreDto[]> {
    if (rows.length === 0) return [];
    const pool = await db
      .select({
        choreId: choreAssignees.choreId,
        id: members.id,
        displayName: members.displayName,
        color: members.color,
      })
      .from(choreAssignees)
      .innerJoin(members, eq(members.id, choreAssignees.memberId))
      .where(
        inArray(
          choreAssignees.choreId,
          rows.map((r) => r.id),
        ),
      )
      .orderBy(asc(choreAssignees.position));
    return rows.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      points: c.points,
      recurrence: c.recurrence,
      weekdays: maskToWeekdays(c.weekdays),
      startDate: c.startDate,
      requiresApproval: c.requiresApproval,
      assignees: pool
        .filter((p) => p.choreId === c.id)
        .map(({ id, displayName, color }) => ({ id, displayName, color })),
      createdAt: c.createdAt.toISOString(),
    }));
  }
}

function normaliseSchedule(input: ChoreInput, today: string, existingStart?: string) {
  const weekdays = input.recurrence === 'weekly' ? weekdaysToMask(input.weekdays ?? []) : 0;
  if (input.recurrence === 'weekly' && weekdays === 0) {
    throw new AppError('validation_failed', 'Pick at least one day for a weekly chore', {
      weekdays: 'Pick at least one day',
    });
  }
  const startDate = input.startDate ?? existingStart ?? today;
  return { recurrence: input.recurrence, weekdays, startDate };
}

async function assertMembersInHousehold(db: Executor, householdId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length !== ids.length) {
    throw new AppError('validation_failed', 'Each person can appear in the rotation once', {
      assigneeIds: 'Duplicate member',
    });
  }
  const found = await db
    .select({ id: members.id })
    .from(members)
    .where(and(eq(members.householdId, householdId), inArray(members.id, unique)));
  if (found.length !== unique.length) {
    throw new AppError('validation_failed', 'Assignees must belong to your household', {
      assigneeIds: 'Unknown member',
    });
  }
}

async function replacePool(db: Executor, choreId: string, memberIds: string[]) {
  await db.delete(choreAssignees).where(eq(choreAssignees.choreId, choreId));
  await db
    .insert(choreAssignees)
    .values(memberIds.map((memberId, position) => ({ choreId, memberId, position })));
}

async function dropUpcomingTodos(db: Executor, choreId: string, today: string) {
  await db
    .delete(tasks)
    .where(and(eq(tasks.choreId, choreId), eq(tasks.status, 'todo'), gte(tasks.dueOn, today)));
}
