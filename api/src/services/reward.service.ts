import { and, asc, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { Database, Executor } from '../db/client.js';
import {
  members,
  pointsLedger,
  redemptions,
  rewards,
  type RedemptionStatus,
  type Reward,
} from '../db/schema.js';
import {
  availablePoints,
  transitionRedemption,
  type RedemptionAction,
} from '../domain/workflow.js';
import { AppError, forbidden, notFound } from '../lib/errors.js';
import { assertParent, iso, type Actor, type MemberRef } from './types.js';

export interface RewardInput {
  title: string;
  description?: string;
  cost: number;
}

export interface RewardDto {
  id: string;
  title: string;
  description: string;
  cost: number;
  createdAt: string;
}

export interface RedemptionDto {
  id: string;
  reward: { id: string; title: string };
  member: MemberRef;
  cost: number;
  status: RedemptionStatus;
  requestedAt: string;
  decidedAt: string | null;
}

const toRewardDto = (r: Reward): RewardDto => ({
  id: r.id,
  title: r.title,
  description: r.description,
  cost: r.cost,
  createdAt: r.createdAt.toISOString(),
});

/** Lock the member row so concurrent requests can't both spend the same points. */
async function lockMember(tx: Executor, memberId: string) {
  await tx.execute(sql`select id from ${members} where ${members.id} = ${memberId} for update`);
}

async function balanceOf(tx: Executor, memberId: string): Promise<number> {
  const [row] = await tx
    .select({ total: sql<number>`coalesce(sum(${pointsLedger.delta}), 0)::int` })
    .from(pointsLedger)
    .where(eq(pointsLedger.memberId, memberId));
  return row?.total ?? 0;
}

async function pendingCosts(tx: Executor, memberId: string): Promise<number[]> {
  const rows = await tx
    .select({ cost: redemptions.cost })
    .from(redemptions)
    .where(and(eq(redemptions.memberId, memberId), eq(redemptions.status, 'requested')));
  return rows.map((r) => r.cost);
}

export class RewardService {
  constructor(private readonly db: Database) {}

  async list(actor: Actor): Promise<RewardDto[]> {
    const rows = await this.db
      .select()
      .from(rewards)
      .where(and(eq(rewards.householdId, actor.householdId), isNull(rewards.archivedAt)))
      .orderBy(asc(rewards.cost), asc(rewards.title));
    return rows.map(toRewardDto);
  }

  async create(actor: Actor, input: RewardInput): Promise<RewardDto> {
    assertParent(actor, 'Only parents can add rewards');
    const [row] = await this.db
      .insert(rewards)
      .values({
        householdId: actor.householdId,
        title: input.title.trim(),
        description: input.description?.trim() ?? '',
        cost: input.cost,
      })
      .returning();
    return toRewardDto(row!);
  }

  async update(actor: Actor, id: string, patch: Partial<RewardInput>): Promise<RewardDto> {
    assertParent(actor, 'Only parents can edit rewards');
    await this.load(this.db, actor, id);
    const [row] = await this.db
      .update(rewards)
      .set({
        ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
        ...(patch.description !== undefined ? { description: patch.description.trim() } : {}),
        ...(patch.cost !== undefined ? { cost: patch.cost } : {}),
      })
      .where(eq(rewards.id, id))
      .returning();
    return toRewardDto(row!);
  }

  async archive(actor: Actor, id: string): Promise<void> {
    assertParent(actor, 'Only parents can remove rewards');
    await this.load(this.db, actor, id);
    await this.db.update(rewards).set({ archivedAt: new Date() }).where(eq(rewards.id, id));
  }

  async redeem(actor: Actor, rewardId: string): Promise<RedemptionDto> {
    if (actor.role !== 'child') throw forbidden('Only children can spend points on rewards');
    const id = await this.db.transaction(async (tx) => {
      const reward = await this.load(tx, actor, rewardId);
      await lockMember(tx, actor.memberId);
      const available = availablePoints(
        await balanceOf(tx, actor.memberId),
        await pendingCosts(tx, actor.memberId),
      );
      if (available < reward.cost) {
        throw new AppError(
          'insufficient_points',
          `You need ${reward.cost - available} more points for ${reward.title}`,
        );
      }
      const [row] = await tx
        .insert(redemptions)
        .values({
          householdId: actor.householdId,
          rewardId: reward.id,
          memberId: actor.memberId,
          cost: reward.cost,
        })
        .returning({ id: redemptions.id });
      return row!.id;
    });
    return this.getRedemption(eq(redemptions.id, id));
  }

  async listRedemptions(actor: Actor, status?: RedemptionStatus): Promise<RedemptionDto[]> {
    const conditions: SQL[] = [eq(redemptions.householdId, actor.householdId)];
    if (actor.role === 'child') conditions.push(eq(redemptions.memberId, actor.memberId));
    if (status) conditions.push(eq(redemptions.status, status));
    const rows = await this.selectRedemptions(and(...conditions)!);
    return rows.map(toRedemptionDto);
  }

  async decide(actor: Actor, id: string, action: RedemptionAction): Promise<RedemptionDto> {
    await this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(redemptions)
        .where(and(eq(redemptions.id, id), eq(redemptions.householdId, actor.householdId)))
        .for('update');
      if (!current) throw notFound('Reward request');
      const next = transitionRedemption(current.status, action, {
        role: actor.role,
        isRequester: current.memberId === actor.memberId,
      });
      if (next.debitPoints) {
        await lockMember(tx, current.memberId);
        const balance = await balanceOf(tx, current.memberId);
        if (balance < current.cost) {
          throw new AppError('insufficient_points', 'Not enough points left to approve this');
        }
        const [reward] = await tx
          .select({ title: rewards.title })
          .from(rewards)
          .where(eq(rewards.id, current.rewardId));
        await tx.insert(pointsLedger).values({
          householdId: current.householdId,
          memberId: current.memberId,
          delta: -current.cost,
          reason: `Reward: ${reward?.title ?? 'reward'}`,
          redemptionId: current.id,
        });
      }
      await tx
        .update(redemptions)
        .set({
          status: next.status,
          decidedAt: new Date(),
          decidedBy: actor.memberId,
        })
        .where(eq(redemptions.id, id));
    });
    return this.getRedemption(eq(redemptions.id, id));
  }

  private async load(db: Executor, actor: Actor, id: string): Promise<Reward> {
    const [row] = await db
      .select()
      .from(rewards)
      .where(
        and(
          eq(rewards.id, id),
          eq(rewards.householdId, actor.householdId),
          isNull(rewards.archivedAt),
        ),
      );
    if (!row) throw notFound('Reward');
    return row;
  }

  private async getRedemption(where: SQL): Promise<RedemptionDto> {
    const [row] = await this.selectRedemptions(where);
    if (!row) throw notFound('Reward request');
    return toRedemptionDto(row);
  }

  private selectRedemptions(where: SQL) {
    return this.db
      .select({
        redemption: redemptions,
        reward: { id: rewards.id, title: rewards.title },
        member: { id: members.id, displayName: members.displayName, color: members.color },
      })
      .from(redemptions)
      .innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
      .innerJoin(members, eq(members.id, redemptions.memberId))
      .where(where)
      .orderBy(desc(redemptions.requestedAt));
  }
}

type RedemptionRow = Awaited<ReturnType<RewardService['selectRedemptions']>>[number];

function toRedemptionDto(row: RedemptionRow): RedemptionDto {
  return {
    id: row.redemption.id,
    reward: row.reward,
    member: row.member,
    cost: row.redemption.cost,
    status: row.redemption.status,
    requestedAt: row.redemption.requestedAt.toISOString(),
    decidedAt: iso(row.redemption.decidedAt),
  };
}
