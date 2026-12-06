import { and, asc, desc, eq, gte, lte, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import {
  households,
  members,
  pointsLedger,
  redemptions,
  tasks,
  type Member,
  type MemberRole,
  type TaskStatus,
} from '../db/schema.js';
import { computeStreak, type StreakResult } from '../domain/streak.js';
import { availablePoints } from '../domain/workflow.js';
import { addDays } from '../lib/dates.js';
import { AppError, forbidden, notFound } from '../lib/errors.js';
import { hashSecret } from '../lib/password.js';
import { ensureTasks, householdToday } from './task.service.js';
import { assertParent, type Actor } from './types.js';

/** How far back streaks look. */
export const STREAK_WINDOW_DAYS = 60;

export interface MemberDto {
  id: string;
  role: MemberRole;
  displayName: string;
  email: string | null;
  color: string;
  createdAt: string;
}

export interface MemberSummaryDto extends MemberDto {
  balance: number;
  available: number;
  streak: StreakResult;
  today: { done: number; total: number };
}

export interface HouseholdDto {
  id: string;
  name: string;
  inviteCode: string;
  timezone: string;
  today: string;
}

export interface NewMemberInput {
  role: MemberRole;
  displayName: string;
  color?: string;
  pin?: string;
  email?: string;
  password?: string;
}

export interface MemberPatch {
  displayName?: string;
  color?: string;
  pin?: string;
}

export function toMemberDto(m: Member): MemberDto {
  return {
    id: m.id,
    role: m.role,
    displayName: m.displayName,
    email: m.email,
    color: m.color,
    createdAt: m.createdAt.toISOString(),
  };
}

export class HouseholdService {
  constructor(private readonly db: Database) {}

  async household(actor: Actor): Promise<HouseholdDto> {
    const [h] = await this.db
      .select()
      .from(households)
      .where(eq(households.id, actor.householdId));
    if (!h) throw notFound('Household');
    const today = await householdToday(this.db, h.id);
    // Only parents need the code that lets children sign in.
    return {
      id: h.id,
      name: h.name,
      inviteCode: actor.role === 'parent' ? h.inviteCode : '',
      timezone: h.timezone,
      today,
    };
  }

  /** Every member with points balance, streak and today's progress. */
  async summaries(actor: Actor): Promise<MemberSummaryDto[]> {
    const today = await householdToday(this.db, actor.householdId);
    const windowStart = addDays(today, -STREAK_WINDOW_DAYS);
    await ensureTasks(this.db, actor.householdId, windowStart, today);

    const [roster, balances, pending, recent] = await Promise.all([
      this.db
        .select()
        .from(members)
        .where(eq(members.householdId, actor.householdId))
        .orderBy(asc(members.role), asc(members.displayName)),
      this.db
        .select({
          memberId: pointsLedger.memberId,
          total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int`,
        })
        .from(pointsLedger)
        .where(eq(pointsLedger.householdId, actor.householdId))
        .groupBy(pointsLedger.memberId),
      this.db
        .select({ memberId: redemptions.memberId, cost: redemptions.cost })
        .from(redemptions)
        .where(
          and(
            eq(redemptions.householdId, actor.householdId),
            eq(redemptions.status, 'requested'),
          ),
        ),
      this.db
        .select({ assigneeId: tasks.assigneeId, dueOn: tasks.dueOn, status: tasks.status })
        .from(tasks)
        .where(
          and(
            eq(tasks.householdId, actor.householdId),
            gte(tasks.dueOn, windowStart),
            lte(tasks.dueOn, today),
          ),
        ),
    ]);

    return roster.map((m) => {
      const balance = balances.find((b) => b.memberId === m.id)?.total ?? 0;
      const byDay = new Map<string, TaskStatus[]>();
      for (const t of recent) {
        if (t.assigneeId !== m.id) continue;
        byDay.set(t.dueOn, [...(byDay.get(t.dueOn) ?? []), t.status]);
      }
      const todays = (byDay.get(today) ?? []).filter((s) => s !== 'excused');
      return {
        ...toMemberDto(m),
        // Only parents see other members' email addresses.
        email: actor.role === 'parent' || m.id === actor.memberId ? m.email : null,
        balance,
        available: availablePoints(
          balance,
          pending.filter((p) => p.memberId === m.id).map((p) => p.cost),
        ),
        streak: computeStreak(byDay, today, windowStart),
        today: {
          done: todays.filter((s) => s === 'approved' || s === 'submitted').length,
          total: todays.length,
        },
      };
    });
  }

  async addMember(actor: Actor, input: NewMemberInput): Promise<MemberDto> {
    assertParent(actor, 'Only parents can add family members');
    if (input.role === 'child' && !input.pin) {
      throw new AppError('validation_failed', 'Children need a PIN', { pin: 'Required' });
    }
    if (input.role === 'parent' && (!input.email || !input.password)) {
      throw new AppError('validation_failed', 'Parents need an email and password', {
        ...(input.email ? {} : { email: 'Required' }),
        ...(input.password ? {} : { password: 'Required' }),
      });
    }
    const [member] = await this.db
      .insert(members)
      .values({
        householdId: actor.householdId,
        role: input.role,
        displayName: input.displayName.trim(),
        color: input.color,
        email: input.role === 'parent' ? input.email!.trim().toLowerCase() : null,
        passwordHash: input.role === 'parent' ? await hashSecret(input.password!) : null,
        pinHash: input.role === 'child' ? await hashSecret(input.pin!) : null,
      })
      .returning();
    return toMemberDto(member!);
  }

  async updateMember(actor: Actor, id: string, patch: MemberPatch): Promise<MemberDto> {
    const target = await this.loadMember(actor, id);
    if (actor.role !== 'parent' && target.id !== actor.memberId) {
      throw forbidden('You can only edit your own profile');
    }
    if (patch.pin !== undefined && (actor.role !== 'parent' || target.role !== 'child')) {
      throw forbidden('Only parents can set a child’s PIN');
    }
    const [updated] = await this.db
      .update(members)
      .set({
        ...(patch.displayName !== undefined ? { displayName: patch.displayName.trim() } : {}),
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.pin !== undefined ? { pinHash: await hashSecret(patch.pin) } : {}),
      })
      .where(eq(members.id, id))
      .returning();
    return toMemberDto(updated!);
  }

  async removeMember(actor: Actor, id: string): Promise<void> {
    assertParent(actor, 'Only parents can remove family members');
    const target = await this.loadMember(actor, id);
    if (target.id === actor.memberId) {
      throw new AppError('conflict', 'You cannot remove yourself');
    }
    await this.db.delete(members).where(eq(members.id, id));
  }

  async ledger(actor: Actor, memberId: string, limit = 50) {
    const target = await this.loadMember(actor, memberId);
    if (actor.role !== 'parent' && target.id !== actor.memberId) {
      throw forbidden('You can only see your own points history');
    }
    const rows = await this.db
      .select()
      .from(pointsLedger)
      .where(eq(pointsLedger.memberId, memberId))
      .orderBy(desc(pointsLedger.createdAt), desc(pointsLedger.id))
      .limit(limit);
    return rows.map((r) => ({
      id: r.id,
      delta: r.delta,
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private async loadMember(actor: Actor, id: string): Promise<Member> {
    const [m] = await this.db
      .select()
      .from(members)
      .where(and(eq(members.id, id), eq(members.householdId, actor.householdId)));
    if (!m) throw notFound('Member');
    return m;
  }
}
