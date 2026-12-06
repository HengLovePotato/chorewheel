/**
 * Seeds a realistic demo family. WIPES all existing data first.
 *
 *   npm run db:seed                 # reset and seed
 *   npm run db:seed -- --if-empty   # seed only when there are no households yet
 */
import { and, eq, lt, sql } from 'drizzle-orm';
import { createDb, type Database } from '../db/client.js';
import {
  choreAssignees,
  chores,
  households,
  members,
  pointsLedger,
  redemptions,
  rewards,
  tasks,
} from '../db/schema.js';
import { weekdaysToMask, type Weekday } from '../domain/schedule.js';
import { addDays, todayIn } from '../lib/dates.js';
import { hashSecret } from '../lib/password.js';
import { ensureTasks } from '../services/task.service.js';

export const DEMO = {
  timezone: 'Asia/Kuala_Lumpur',
  inviteCode: 'MAPLE-2026',
  password: 'chorewheel123',
  parents: [
    { displayName: 'Mei', email: 'mei@chorewheel.test', color: '#0EA5E9' },
    { displayName: 'Daniel', email: 'daniel@chorewheel.test', color: '#64748B' },
  ],
  kids: [
    { displayName: 'Ethan', pin: '1111', color: '#F97316' },
    { displayName: 'Sofia', pin: '2222', color: '#A855F7' },
    { displayName: 'Leo', pin: '3333', color: '#22C55E' },
  ],
} as const;

/** Small deterministic PRNG so every seed run produces the same history. */
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function seed(db: Database, now = new Date()): Promise<void> {
  const rand = mulberry32(20261206);
  const today = todayIn(DEMO.timezone, now);
  const historyStart = addDays(today, -21);

  await db.execute(
    sql`truncate ${pointsLedger}, ${redemptions}, ${rewards}, ${tasks}, ${choreAssignees}, ${chores}, ${members}, ${households} restart identity cascade`,
  );

  const [household] = await db
    .insert(households)
    .values({ name: 'The Tan Family', inviteCode: DEMO.inviteCode, timezone: DEMO.timezone })
    .returning();
  const hid = household!.id;

  const passwordHash = await hashSecret(DEMO.password);
  const parents = await db
    .insert(members)
    .values(
      DEMO.parents.map((p) => ({
        householdId: hid,
        role: 'parent' as const,
        displayName: p.displayName,
        email: p.email,
        passwordHash,
        color: p.color,
      })),
    )
    .returning();
  const kids = await db
    .insert(members)
    .values(
      await Promise.all(
        DEMO.kids.map(async (k) => ({
          householdId: hid,
          role: 'child' as const,
          displayName: k.displayName,
          pinHash: await hashSecret(k.pin),
          color: k.color,
        })),
      ),
    )
    .returning();
  const mei = parents[0]!;
  const kid = (name: string) => kids.find((k) => k.displayName === name)!.id;
  const [ethan, sofia, leo] = [kid('Ethan'), kid('Sofia'), kid('Leo')];

  const choreDefs: Array<{
    title: string;
    description: string;
    points: number;
    recurrence: 'once' | 'daily' | 'weekly';
    weekdays?: Weekday[];
    startDate?: string;
    requiresApproval: boolean;
    pool: string[];
  }> = [
    {
      title: 'Feed Mochi',
      description: 'Half a scoop of dry food and fresh water. Rinse the bowl first.',
      points: 5,
      recurrence: 'daily',
      requiresApproval: false,
      pool: [ethan, sofia, leo],
    },
    {
      title: 'Empty the dishwasher',
      description: 'Plates in the cupboard, cutlery in the drawer, sharp knives to a parent.',
      points: 10,
      recurrence: 'daily',
      requiresApproval: true,
      pool: [ethan, sofia],
    },
    {
      title: 'Set the dinner table',
      description: 'Placemats, cutlery, cups and the water jug.',
      points: 5,
      recurrence: 'daily',
      requiresApproval: false,
      pool: [leo, sofia],
    },
    {
      title: 'Take out the recycling',
      description: 'Rinse tins, flatten boxes, wheel the blue bin to the gate.',
      points: 15,
      recurrence: 'weekly',
      weekdays: ['tue', 'fri'],
      requiresApproval: true,
      pool: [ethan, leo],
    },
    {
      title: 'Water the balcony plants',
      description: 'Herbs get a small cup each; the big pots get a full can.',
      points: 8,
      recurrence: 'weekly',
      weekdays: ['mon', 'thu'],
      requiresApproval: false,
      pool: [sofia, leo],
    },
    {
      title: 'Vacuum the living room',
      description: 'Move the cushions and get under the sofa.',
      points: 20,
      recurrence: 'weekly',
      weekdays: ['sat'],
      requiresApproval: true,
      pool: [ethan, sofia],
    },
    {
      title: 'Piano practice',
      description: '20 minutes, scales first. Tick it off when the timer goes.',
      points: 10,
      recurrence: 'daily',
      requiresApproval: true,
      pool: [sofia],
    },
    {
      title: 'Wash the car',
      description: 'Bucket, sponge, and dry it with the old towels before it spots.',
      points: 40,
      recurrence: 'once',
      startDate: addDays(today, 2),
      requiresApproval: true,
      pool: [ethan],
    },
  ];

  for (const def of choreDefs) {
    const [chore] = await db
      .insert(chores)
      .values({
        householdId: hid,
        title: def.title,
        description: def.description,
        points: def.points,
        recurrence: def.recurrence,
        weekdays: def.weekdays ? weekdaysToMask(def.weekdays) : 0,
        startDate: def.startDate ?? historyStart,
        requiresApproval: def.requiresApproval,
        createdBy: mei.id,
      })
      .returning();
    await db
      .insert(choreAssignees)
      .values(def.pool.map((memberId, position) => ({ choreId: chore!.id, memberId, position })));
  }

  // Materialise the last three weeks plus the coming week, then play out history.
  await ensureTasks(db, hid, historyStart, addDays(today, 7));
  const past = await db
    .select({ task: tasks, title: chores.title, requiresApproval: chores.requiresApproval })
    .from(tasks)
    .innerJoin(chores, eq(chores.id, tasks.choreId))
    .where(and(eq(tasks.householdId, hid), lt(tasks.dueOn, today)));

  for (const { task, title, requiresApproval } of past) {
    const daysAgo = Math.round((Date.parse(today) - Date.parse(task.dueOn)) / 86_400_000);
    const roll = rand();
    let status: 'approved' | 'excused' | 'todo' | 'submitted' = 'approved';
    if (task.assigneeId === ethan) {
      // Ethan is on a roll: nothing missed in the last 10 days.
      if (daysAgo > 10 && roll < 0.12) status = 'todo';
    } else if (task.assigneeId === sofia) {
      if (daysAgo === 4 && title === 'Empty the dishwasher') status = 'todo';
      else if (roll < 0.06) status = 'excused';
    } else if (roll < 0.15) {
      status = 'todo';
    }
    // Make the last two days predictable so the demo always has something to act on:
    // yesterday's checked chores wait for review, and Leo forgot his recent jobs.
    if (daysAgo <= 2 && task.assigneeId === leo) status = 'todo';
    else if (daysAgo === 1 && requiresApproval) status = 'submitted';
    if (status === 'todo') continue;

    const at = new Date(`${task.dueOn}T11:30:00Z`);
    await db
      .update(tasks)
      .set({
        status,
        submittedAt: status === 'excused' ? null : at,
        reviewedAt: status === 'submitted' ? null : at,
        reviewedBy: status === 'submitted' ? null : mei.id,
        updatedAt: at,
      })
      .where(eq(tasks.id, task.id));
    if (status === 'approved') {
      await db.insert(pointsLedger).values({
        householdId: hid,
        memberId: task.assigneeId,
        delta: task.points,
        reason: `Chore: ${title}`,
        taskId: task.id,
        createdAt: at,
      });
    }
  }

  // A couple of today's tasks are already done.
  const todays = await db
    .select({ task: tasks, title: chores.title })
    .from(tasks)
    .innerJoin(chores, eq(chores.id, tasks.choreId))
    .where(and(eq(tasks.householdId, hid), eq(tasks.dueOn, today)));
  for (const { task, title } of todays) {
    if (title === 'Feed Mochi') {
      await db
        .update(tasks)
        .set({ status: 'approved', submittedAt: now, reviewedAt: now, reviewedBy: task.assigneeId })
        .where(eq(tasks.id, task.id));
      await db.insert(pointsLedger).values({
        householdId: hid,
        memberId: task.assigneeId,
        delta: task.points,
        reason: `Chore: ${title}`,
        taskId: task.id,
      });
    }
  }

  const rewardRows = await db
    .insert(rewards)
    .values([
      {
        householdId: hid,
        title: '30 minutes of extra screen time',
        description: 'Use it any day this week.',
        cost: 40,
      },
      {
        householdId: hid,
        title: 'Pick the Friday movie',
        description: 'Your choice, within the family rating rules.',
        cost: 60,
      },
      {
        householdId: hid,
        title: 'Stay up 30 minutes late',
        description: 'Weekend nights only.',
        cost: 80,
      },
      {
        householdId: hid,
        title: 'Ice cream outing',
        description: 'Two scoops at the place by the park.',
        cost: 120,
      },
      {
        householdId: hid,
        title: 'New LEGO set',
        description: 'Up to RM 80. A big goal worth saving for.',
        cost: 600,
      },
    ])
    .returning();
  const reward = (title: string) => rewardRows.find((r) => r.title.startsWith(title))!;

  const movie = reward('Pick the Friday movie');
  const decidedAt = new Date(`${addDays(today, -6)}T12:00:00Z`);
  const [approved] = await db
    .insert(redemptions)
    .values({
      householdId: hid,
      rewardId: movie.id,
      memberId: ethan,
      cost: movie.cost,
      status: 'approved',
      requestedAt: new Date(`${addDays(today, -7)}T10:00:00Z`),
      decidedAt,
      decidedBy: mei.id,
    })
    .returning();
  await db.insert(pointsLedger).values({
    householdId: hid,
    memberId: ethan,
    delta: -movie.cost,
    reason: `Reward: ${movie.title}`,
    redemptionId: approved!.id,
    createdAt: decidedAt,
  });
  const screen = reward('30 minutes');
  await db.insert(redemptions).values({
    householdId: hid,
    rewardId: screen.id,
    memberId: sofia,
    cost: screen.cost,
    status: 'requested',
  });
}

const isMain = process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js');
if (isMain) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is not set');
    process.exit(1);
  }
  if (process.env.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    console.error('Refusing to wipe a production database. Pass --force if you really mean it.');
    process.exit(1);
  }
  const { db, pool } = createDb(url);
  const onlyIfEmpty = process.argv.includes('--if-empty');
  (async () => {
    if (onlyIfEmpty) {
      const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(households);
      if ((row?.n ?? 0) > 0) {
        console.info('Database already has data; skipping the demo seed.');
        return false;
      }
    }
    await seed(db);
    return true;
  })()
    .then((seeded) => {
      if (!seeded) return;
      console.info('Seeded demo family "The Tan Family"');
      console.info(`  Parents: ${DEMO.parents.map((p) => p.email).join(', ')} / ${DEMO.password}`);
      console.info(
        `  Kids (family code ${DEMO.inviteCode}): ${DEMO.kids.map((k) => `${k.displayName} ${k.pin}`).join(', ')}`,
      );
    })
    .catch((err: unknown) => {
      console.error(err);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
