import { sql } from 'drizzle-orm';
import {
  bigserial,
  boolean,
  check,
  date,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const memberRole = pgEnum('member_role', ['parent', 'child']);
export const recurrenceKind = pgEnum('recurrence_kind', ['once', 'daily', 'weekly']);
export const taskStatus = pgEnum('task_status', [
  'todo',
  'submitted',
  'approved',
  'rejected',
  'excused',
]);
export const redemptionStatus = pgEnum('redemption_status', [
  'requested',
  'approved',
  'declined',
  'cancelled',
]);

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const households = pgTable(
  'households',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    /** Short code children type on the kid sign-in screen, e.g. MAPLE-4821. */
    inviteCode: text('invite_code').notNull().unique('households_invite_code_key'),
    /** IANA time zone used to decide what "today" means for the family. */
    timezone: text('timezone').notNull().default('UTC'),
    createdAt: createdAt(),
  },
  (t) => [check('households_name_length', sql`char_length(${t.name}) between 1 and 80`)],
);

export const members = pgTable(
  'members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    role: memberRole('role').notNull(),
    displayName: text('display_name').notNull(),
    email: text('email'),
    passwordHash: text('password_hash'),
    pinHash: text('pin_hash'),
    color: text('color').notNull().default('#6366F1'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('members_household_name_key').on(t.householdId, sql`lower(${t.displayName})`),
    uniqueIndex('members_email_key')
      .on(sql`lower(${t.email})`)
      .where(sql`${t.email} is not null`),
    index('members_household_idx').on(t.householdId),
    check(
      'members_credentials',
      sql`(${t.role} = 'parent' and ${t.email} is not null and ${t.passwordHash} is not null)
        or (${t.role} = 'child' and ${t.pinHash} is not null)`,
    ),
    check('members_display_name_length', sql`char_length(${t.displayName}) between 1 and 40`),
    check('members_color_hex', sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
  ],
);

export const chores = pgTable(
  'chores',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    points: integer('points').notNull(),
    recurrence: recurrenceKind('recurrence').notNull(),
    /** Bit mask of weekdays for weekly chores: Mon=1, Tue=2, Wed=4 ... Sun=64. */
    weekdays: smallint('weekdays').notNull().default(0),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    requiresApproval: boolean('requires_approval').notNull().default(true),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => members.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('chores_household_idx').on(t.householdId),
    check('chores_points_range', sql`${t.points} between 1 and 1000`),
    check('chores_title_length', sql`char_length(${t.title}) between 1 and 80`),
    check('chores_weekdays_range', sql`${t.weekdays} between 0 and 127`),
    check('chores_weekly_has_days', sql`${t.recurrence} <> 'weekly' or ${t.weekdays} > 0`),
  ],
);

/** Ordered rotation pool: occurrence n of a chore goes to the assignee at position n mod size. */
export const choreAssignees = pgTable(
  'chore_assignees',
  {
    choreId: uuid('chore_id')
      .notNull()
      .references(() => chores.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    position: smallint('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.choreId, t.memberId] }),
    unique('chore_assignees_position_key').on(t.choreId, t.position),
    index('chore_assignees_member_idx').on(t.memberId),
  ],
);

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    choreId: uuid('chore_id')
      .notNull()
      .references(() => chores.id, { onDelete: 'cascade' }),
    assigneeId: uuid('assignee_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    dueOn: date('due_on', { mode: 'string' }).notNull(),
    /** Points are copied from the chore so later edits don't rewrite history. */
    points: integer('points').notNull(),
    status: taskStatus('status').notNull().default('todo'),
    note: text('note').notNull().default(''),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => members.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique('tasks_chore_due_key').on(t.choreId, t.dueOn),
    index('tasks_household_due_idx').on(t.householdId, t.dueOn),
    index('tasks_assignee_due_idx').on(t.assigneeId, t.dueOn),
    index('tasks_pending_review_idx')
      .on(t.householdId)
      .where(sql`${t.status} = 'submitted'`),
  ],
);

export const rewards = pgTable(
  'rewards',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description').notNull().default(''),
    cost: integer('cost').notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    index('rewards_household_idx').on(t.householdId),
    check('rewards_cost_range', sql`${t.cost} between 1 and 100000`),
    check('rewards_title_length', sql`char_length(${t.title}) between 1 and 80`),
  ],
);

export const redemptions = pgTable(
  'redemptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    rewardId: uuid('reward_id')
      .notNull()
      .references(() => rewards.id, { onDelete: 'restrict' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    cost: integer('cost').notNull(),
    status: redemptionStatus('status').notNull().default('requested'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => members.id, { onDelete: 'set null' }),
  },
  (t) => [
    index('redemptions_household_status_idx').on(t.householdId, t.status),
    index('redemptions_member_idx').on(t.memberId),
    check('redemptions_cost_positive', sql`${t.cost} > 0`),
  ],
);

/** Append-only points ledger. A member's balance is the sum of their deltas. */
export const pointsLedger = pgTable(
  'points_ledger',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    householdId: uuid('household_id')
      .notNull()
      .references(() => households.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => members.id, { onDelete: 'cascade' }),
    delta: integer('delta').notNull(),
    reason: text('reason').notNull(),
    taskId: uuid('task_id')
      .unique('points_ledger_task_key')
      .references(() => tasks.id, { onDelete: 'set null' }),
    redemptionId: uuid('redemption_id')
      .unique('points_ledger_redemption_key')
      .references(() => redemptions.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    index('points_ledger_member_idx').on(t.memberId),
    check('points_ledger_delta_nonzero', sql`${t.delta} <> 0`),
  ],
);

export type Household = typeof households.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Chore = typeof chores.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type Reward = typeof rewards.$inferSelect;
export type Redemption = typeof redemptions.$inferSelect;
export type LedgerEntry = typeof pointsLedger.$inferSelect;
export type MemberRole = (typeof memberRole.enumValues)[number];
export type TaskStatus = (typeof taskStatus.enumValues)[number];
export type RedemptionStatus = (typeof redemptionStatus.enumValues)[number];
export type RecurrenceKind = (typeof recurrenceKind.enumValues)[number];
