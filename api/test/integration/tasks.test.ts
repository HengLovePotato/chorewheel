import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addKid,
  createTestApp,
  inDays,
  resetDb,
  signupFamily,
  today,
  type Json,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

async function setup(requiresApproval = true) {
  const fam = await signupFamily(ctx.app);
  const ivy = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
  const max = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Max');
  const chore = await fam.api.post('/api/v1/chores', {
    title: 'Empty the dishwasher',
    points: 10,
    recurrence: 'daily',
    requiresApproval,
    assigneeIds: [ivy.id, max.id],
  });
  const list = await fam.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(3)}`);
  const tasks: Json[] = list.body.tasks;
  return { fam, ivy, max, chore: chore.body, tasks, todayTask: tasks[0] };
}

const balanceOf = async (api: Awaited<ReturnType<typeof setup>>['fam']['api'], id: string) => {
  const res = await api.get('/api/v1/household');
  return res.body.members.find((m: Json) => m.id === id);
};

describe('task generation', () => {
  it('rotates daily occurrences through the pool', async () => {
    const { ivy, max, tasks } = await setup();
    expect(tasks.map((t) => t.dueOn)).toEqual([today(), inDays(1), inDays(2), inDays(3)]);
    expect(tasks.map((t) => t.assignee.id)).toEqual([ivy.id, max.id, ivy.id, max.id]);
  });

  it('shows children only their own tasks', async () => {
    const { ivy } = await setup();
    const res = await ivy.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(3)}`);
    expect(res.body.tasks).toHaveLength(2);
    expect(res.body.tasks.every((t: Json) => t.assignee.id === ivy.id)).toBe(true);
  });

  it('validates the date range', async () => {
    const { fam } = await setup();
    expect((await fam.api.get(`/api/v1/tasks?from=${inDays(2)}&to=${today()}`)).status).toBe(400);
    expect((await fam.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(90)}`)).status).toBe(400);
    expect((await fam.api.get(`/api/v1/tasks?from=yesterday&to=${today()}`)).status).toBe(400);
  });

  it('is idempotent across repeated reads', async () => {
    const { fam, tasks } = await setup();
    const again = await fam.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(3)}`);
    expect(again.body.tasks.map((t: Json) => t.id)).toEqual(tasks.map((t) => t.id));
  });
});

describe('review workflow', () => {
  it('submits, approves and credits points', async () => {
    const { fam, ivy, todayTask } = await setup();
    const done = await ivy.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    expect(done.status).toBe(200);
    expect(done.body.status).toBe('submitted');

    const queue = await fam.api.get('/api/v1/approvals');
    expect(queue.body.tasks.map((t: Json) => t.id)).toEqual([todayTask.id]);

    const approved = await fam.api.post(`/api/v1/tasks/${todayTask.id}/approve`);
    expect(approved.body.status).toBe('approved');
    expect((await balanceOf(fam.api, ivy.id)).balance).toBe(10);

    const ledger = await ivy.api.get(`/api/v1/members/${ivy.id}/ledger`);
    expect(ledger.body[0]).toMatchObject({ delta: 10, reason: 'Chore: Empty the dishwasher' });
  });

  it('never credits the same task twice', async () => {
    const { fam, ivy, todayTask } = await setup();
    await ivy.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    await fam.api.post(`/api/v1/tasks/${todayTask.id}/approve`);
    const again = await fam.api.post(`/api/v1/tasks/${todayTask.id}/approve`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('invalid_transition');
    expect((await balanceOf(fam.api, ivy.id)).balance).toBe(10);
  });

  it('sends work back with a note and accepts a redo', async () => {
    const { fam, ivy, todayTask } = await setup();
    await ivy.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    const noNote = await fam.api.post(`/api/v1/tasks/${todayTask.id}/reject`, {});
    expect(noNote.status).toBe(400);
    const rejected = await fam.api.post(`/api/v1/tasks/${todayTask.id}/reject`, {
      note: 'The cutlery is still in the basket',
    });
    expect(rejected.body).toMatchObject({
      status: 'rejected',
      note: 'The cutlery is still in the basket',
    });
    const redo = await ivy.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    expect(redo.body.status).toBe('submitted');
  });

  it('approves straight away when the chore needs no approval', async () => {
    const { fam, ivy, todayTask } = await setup(false);
    const done = await ivy.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    expect(done.body.status).toBe('approved');
    const member = await balanceOf(fam.api, ivy.id);
    expect(member.balance).toBe(10);
    expect(member.today).toEqual({ done: 1, total: 1 });
    expect(member.streak.current).toBe(1);
  });

  it('stops siblings completing each other’s tasks', async () => {
    const { max, todayTask } = await setup();
    const res = await max.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    expect(res.status).toBe(403);
  });

  it('stops children approving their own work', async () => {
    const { ivy, todayTask } = await setup();
    await ivy.api.post(`/api/v1/tasks/${todayTask.id}/complete`);
    expect((await ivy.api.post(`/api/v1/tasks/${todayTask.id}/approve`)).status).toBe(403);
    expect((await ivy.api.get('/api/v1/approvals')).status).toBe(403);
  });

  it('does not allow completing future tasks', async () => {
    const { ivy, tasks } = await setup();
    const future = tasks.find((t) => t.assignee.id === ivy.id && t.dueOn > today());
    const res = await ivy.api.post(`/api/v1/tasks/${future.id}/complete`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('not_due_yet');
  });

  it('lets a parent excuse and reopen a task', async () => {
    const { fam, todayTask } = await setup();
    const excused = await fam.api.post(`/api/v1/tasks/${todayTask.id}/excuse`);
    expect(excused.body.status).toBe('excused');
    const reopened = await fam.api.post(`/api/v1/tasks/${todayTask.id}/reopen`);
    expect(reopened.body.status).toBe('todo');
  });

  it('hides other households’ tasks', async () => {
    const { todayTask } = await setup();
    const stranger = await signupFamily(ctx.app);
    const res = await stranger.api.post(`/api/v1/tasks/${todayTask.id}/approve`);
    expect(res.status).toBe(404);
  });

  it('flags overdue tasks from earlier days', async () => {
    const fam = await signupFamily(ctx.app);
    const ivy = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
    await fam.api.post('/api/v1/chores', {
      title: 'Feed the fish',
      points: 5,
      recurrence: 'daily',
      startDate: inDays(-2),
      assigneeIds: [ivy.id],
    });
    const res = await ivy.api.get(`/api/v1/tasks?from=${inDays(-2)}&to=${today()}`);
    expect(res.body.tasks.map((t: Json) => t.overdue)).toEqual([true, true, false]);
    const summary = await balanceOf(fam.api, ivy.id);
    expect(summary.streak).toEqual({ current: 0, best: 0 });
  });
});
