import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addKid,
  createTestApp,
  inDays,
  resetDb,
  signupFamily,
  today,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

async function family() {
  const fam = await signupFamily(ctx.app);
  const ivy = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
  const max = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Max');
  return { fam, ivy, max };
}

describe('chores', () => {
  it('creates a weekly chore with a rotation', async () => {
    const { fam, ivy, max } = await family();
    const res = await fam.api.post('/api/v1/chores', {
      title: 'Take out the bins',
      points: 15,
      recurrence: 'weekly',
      weekdays: ['fri', 'tue'],
      assigneeIds: [max.id, ivy.id],
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      title: 'Take out the bins',
      weekdays: ['tue', 'fri'],
      startDate: today(),
      requiresApproval: true,
    });
    expect(res.body.assignees.map((a: { displayName: string }) => a.displayName)).toEqual([
      'Max',
      'Ivy',
    ]);
    const list = await fam.api.get('/api/v1/chores');
    expect(list.body).toHaveLength(1);
    expect((await ivy.api.get(`/api/v1/chores/${res.body.id}`)).status).toBe(200);
  });

  it('requires weekdays for weekly chores', async () => {
    const { fam, ivy } = await family();
    const res = await fam.api.post('/api/v1/chores', {
      title: 'Bins',
      points: 5,
      recurrence: 'weekly',
      assigneeIds: [ivy.id],
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.weekdays).toBeDefined();
  });

  it('rejects assignees from another household and duplicates', async () => {
    const { fam, ivy } = await family();
    const other = await signupFamily(ctx.app);
    const foreign = await fam.api.post('/api/v1/chores', {
      title: 'Bins',
      points: 5,
      recurrence: 'daily',
      assigneeIds: [other.member.id],
    });
    expect(foreign.status).toBe(400);
    const dup = await fam.api.post('/api/v1/chores', {
      title: 'Bins',
      points: 5,
      recurrence: 'daily',
      assigneeIds: [ivy.id, ivy.id],
    });
    expect(dup.status).toBe(400);
  });

  it('only lets parents create, edit and delete chores', async () => {
    const { fam, ivy } = await family();
    const body = { title: 'Bins', points: 5, recurrence: 'daily', assigneeIds: [ivy.id] };
    expect((await ivy.api.post('/api/v1/chores', body)).status).toBe(403);
    const chore = await fam.api.post('/api/v1/chores', body);
    expect((await ivy.api.patch(`/api/v1/chores/${chore.body.id}`, { points: 99 })).status).toBe(
      403,
    );
    expect((await ivy.api.delete(`/api/v1/chores/${chore.body.id}`)).status).toBe(403);
  });

  it('re-plans upcoming tasks when the rotation changes', async () => {
    const { fam, ivy, max } = await family();
    const chore = await fam.api.post('/api/v1/chores', {
      title: 'Dishes',
      points: 10,
      recurrence: 'daily',
      assigneeIds: [ivy.id],
    });
    const before = await fam.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(1)}`);
    expect(before.body.tasks.map((t: { assignee: { id: string } }) => t.assignee.id)).toEqual([
      ivy.id,
      ivy.id,
    ]);

    const patched = await fam.api.patch(`/api/v1/chores/${chore.body.id}`, {
      assigneeIds: [max.id, ivy.id],
      points: 12,
    });
    expect(patched.status).toBe(200);
    const after = await fam.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(1)}`);
    expect(after.body.tasks.map((t: { assignee: { id: string } }) => t.assignee.id)).toEqual([
      max.id,
      ivy.id,
    ]);
    expect(after.body.tasks[0].points).toBe(12);
  });

  it('archives chores but keeps finished history', async () => {
    const { fam, ivy } = await family();
    const chore = await fam.api.post('/api/v1/chores', {
      title: 'Feed the fish',
      points: 5,
      recurrence: 'daily',
      requiresApproval: false,
      assigneeIds: [ivy.id],
    });
    const tasks = await ivy.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(3)}`);
    await ivy.api.post(`/api/v1/tasks/${tasks.body.tasks[0].id}/complete`);

    expect((await fam.api.delete(`/api/v1/chores/${chore.body.id}`)).status).toBe(204);
    expect((await fam.api.get(`/api/v1/chores/${chore.body.id}`)).status).toBe(404);
    const after = await fam.api.get(`/api/v1/tasks?from=${today()}&to=${inDays(3)}`);
    expect(after.body.tasks).toHaveLength(1);
    expect(after.body.tasks[0].status).toBe('approved');
  });
});
