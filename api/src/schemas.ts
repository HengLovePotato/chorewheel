import { z } from 'zod';
import { WEEKDAYS } from './domain/schedule.js';
import { isIsoDate } from './lib/dates.js';

// ---------- shared ----------
export const isoDate = z
  .string()
  .refine(isIsoDate, { message: 'Must be a date in YYYY-MM-DD format' })
  .meta({ example: '2026-12-06', format: 'date' });
export const uuidParam = z.object({ id: z.uuid() });
export const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a hex colour like #22C55E');
const name = (max: number) => z.string().trim().min(1, 'Required').max(max);

export const errorResponse = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      fields: z.record(z.string(), z.string()).optional(),
    }),
  })
  .meta({ id: 'Error' });

export const memberRef = z.object({ id: z.uuid(), displayName: z.string(), color: z.string() });

export const memberSchema = z
  .object({
    id: z.uuid(),
    role: z.enum(['parent', 'child']),
    displayName: z.string(),
    email: z.string().nullable(),
    color: z.string(),
    createdAt: z.string(),
  })
  .meta({ id: 'Member' });

export const memberSummarySchema = memberSchema
  .extend({
    balance: z.number().int(),
    available: z.number().int(),
    streak: z.object({ current: z.number().int(), best: z.number().int() }),
    today: z.object({ done: z.number().int(), total: z.number().int() }),
  })
  .meta({ id: 'MemberSummary' });

export const householdSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    inviteCode: z.string().describe('Empty for children'),
    timezone: z.string(),
    today: isoDate.describe("Today's date in the household time zone"),
  })
  .meta({ id: 'Household' });

// ---------- auth ----------
export const signupBody = z.object({
  householdName: name(80),
  displayName: name(40),
  email: z.email().max(254),
  password: z.string().min(8, 'At least 8 characters').max(128),
  timezone: z.string().max(64).optional(),
});
export const loginBody = z.object({
  email: z.email(),
  password: z.string().min(1, 'Required').max(128),
});
export const kidLoginBody = z.object({
  inviteCode: z.string().trim().min(4).max(20),
  displayName: name(40),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be 4 digits'),
});
export const authResponse = z
  .object({ token: z.string(), member: memberSchema, household: householdSchema })
  .meta({ id: 'AuthResponse' });

// ---------- members ----------
export const newMemberBody = z.object({
  role: z.enum(['parent', 'child']).default('child'),
  displayName: name(40),
  color: hexColor.optional(),
  pin: z
    .string()
    .regex(/^\d{4}$/, 'PIN must be 4 digits')
    .optional(),
  email: z.email().optional(),
  password: z.string().min(8).max(128).optional(),
});
export const memberPatchBody = z
  .object({
    displayName: name(40).optional(),
    color: hexColor.optional(),
    pin: z
      .string()
      .regex(/^\d{4}$/, 'PIN must be 4 digits')
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export const ledgerEntrySchema = z
  .object({
    id: z.number().int(),
    delta: z.number().int(),
    reason: z.string(),
    createdAt: z.string(),
  })
  .meta({ id: 'LedgerEntry' });

// ---------- chores ----------
const choreFields = {
  title: name(80),
  description: z.string().trim().max(500).optional(),
  points: z.number().int().min(1).max(1000),
  recurrence: z.enum(['once', 'daily', 'weekly']),
  weekdays: z.array(z.enum(WEEKDAYS)).max(7).optional(),
  startDate: isoDate.optional(),
  requiresApproval: z.boolean().optional(),
  assigneeIds: z.array(z.uuid()).min(1, 'Pick at least one person').max(12),
};
export const choreBody = z.object(choreFields);
export const chorePatchBody = z
  .object(choreFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export const choreSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    description: z.string(),
    points: z.number().int(),
    recurrence: z.enum(['once', 'daily', 'weekly']),
    weekdays: z.array(z.enum(WEEKDAYS)),
    startDate: z.string(),
    requiresApproval: z.boolean(),
    assignees: z.array(memberRef).describe('Rotation order'),
    createdAt: z.string(),
  })
  .meta({ id: 'Chore' });

// ---------- tasks ----------
export const taskStatusEnum = z.enum(['todo', 'submitted', 'approved', 'rejected', 'excused']);
export const taskQuery = z.object({
  from: isoDate,
  to: isoDate,
  assigneeId: z.uuid().optional(),
  status: taskStatusEnum.optional(),
});
export const rejectBody = z.object({
  note: z.string().trim().min(1, 'Tell them what to fix').max(280),
});
export const taskSchema = z
  .object({
    id: z.uuid(),
    choreId: z.uuid(),
    title: z.string(),
    assignee: memberRef,
    dueOn: z.string(),
    points: z.number().int(),
    status: taskStatusEnum,
    note: z.string(),
    requiresApproval: z.boolean(),
    overdue: z.boolean(),
    submittedAt: z.string().nullable(),
    reviewedAt: z.string().nullable(),
  })
  .meta({ id: 'Task' });

// ---------- rewards ----------
export const rewardBody = z.object({
  title: name(80),
  description: z.string().trim().max(500).optional(),
  cost: z.number().int().min(1).max(100_000),
});
export const rewardPatchBody = rewardBody
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
export const rewardSchema = z
  .object({
    id: z.uuid(),
    title: z.string(),
    description: z.string(),
    cost: z.number().int(),
    createdAt: z.string(),
  })
  .meta({ id: 'Reward' });
export const redemptionStatusEnum = z.enum(['requested', 'approved', 'declined', 'cancelled']);
export const redemptionSchema = z
  .object({
    id: z.uuid(),
    reward: z.object({ id: z.uuid(), title: z.string() }),
    member: memberRef,
    cost: z.number().int(),
    status: redemptionStatusEnum,
    requestedAt: z.string(),
    decidedAt: z.string().nullable(),
  })
  .meta({ id: 'Redemption' });
