import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addKid,
  createTestApp,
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

/** A family where Ivy has already earned `points` points. */
async function setup(points = 50) {
  const fam = await signupFamily(ctx.app);
  const ivy = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
  await fam.api.post('/api/v1/chores', {
    title: 'Big job',
    points,
    recurrence: 'once',
    requiresApproval: false,
    assigneeIds: [ivy.id],
  });
  const tasks = await ivy.api.get(`/api/v1/tasks?from=${today()}&to=${today()}`);
  await ivy.api.post(`/api/v1/tasks/${tasks.body.tasks[0].id}/complete`);
  const movie = await fam.api.post('/api/v1/rewards', { title: 'Pick the movie', cost: 30 });
  const lego = await fam.api.post('/api/v1/rewards', { title: 'LEGO set', cost: 500 });
  return { fam, ivy, movie: movie.body, lego: lego.body };
}

async function ivyBalance(fam: Json, ivyId: string) {
  const res = await fam.api.get('/api/v1/household');
  return res.body.members.find((m: Json) => m.id === ivyId);
}

describe('rewards', () => {
  it('lists rewards cheapest first and lets only parents manage them', async () => {
    const { fam, ivy, movie } = await setup();
    const list = await ivy.api.get('/api/v1/rewards');
    expect(list.body.map((r: Json) => r.title)).toEqual(['Pick the movie', 'LEGO set']);
    expect((await ivy.api.post('/api/v1/rewards', { title: 'x', cost: 1 })).status).toBe(403);
    const edited = await fam.api.patch(`/api/v1/rewards/${movie.id}`, { cost: 35 });
    expect(edited.body.cost).toBe(35);
    expect((await fam.api.delete(`/api/v1/rewards/${movie.id}`)).status).toBe(204);
    expect((await ivy.api.get('/api/v1/rewards')).body).toHaveLength(1);
  });

  it('refuses a request the child cannot afford', async () => {
    const { ivy, lego } = await setup();
    const res = await ivy.api.post(`/api/v1/rewards/${lego.id}/redeem`);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('insufficient_points');
  });

  it('reserves points while a request is pending', async () => {
    const { fam, ivy, movie } = await setup(50);
    const first = await ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`);
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('requested');
    expect(await ivyBalance(fam, ivy.id)).toMatchObject({ balance: 50, available: 20 });
    const second = await ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`);
    expect(second.status).toBe(422);
  });

  it('deducts points when a parent approves', async () => {
    const { fam, ivy, movie } = await setup(50);
    const req = await ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`);
    const queue = await fam.api.get('/api/v1/approvals');
    expect(queue.body.redemptions).toHaveLength(1);
    const approved = await fam.api.post(`/api/v1/redemptions/${req.body.id}/approve`);
    expect(approved.body.status).toBe('approved');
    expect(await ivyBalance(fam, ivy.id)).toMatchObject({ balance: 20, available: 20 });
    const ledger = await ivy.api.get(`/api/v1/members/${ivy.id}/ledger`);
    expect(ledger.body[0]).toMatchObject({ delta: -30, reason: 'Reward: Pick the movie' });
  });

  it('releases reserved points when declined or cancelled', async () => {
    const { fam, ivy, movie } = await setup(50);
    const a = await ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`);
    await fam.api.post(`/api/v1/redemptions/${a.body.id}/decline`);
    const b = await ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`);
    expect((await fam.api.post(`/api/v1/redemptions/${b.body.id}/cancel`)).status).toBe(403);
    expect((await ivy.api.post(`/api/v1/redemptions/${b.body.id}/cancel`)).body.status).toBe(
      'cancelled',
    );
    expect(await ivyBalance(fam, ivy.id)).toMatchObject({ balance: 50, available: 50 });
    const mine = await ivy.api.get('/api/v1/redemptions');
    expect(mine.body.map((r: Json) => r.status).sort()).toEqual(['cancelled', 'declined']);
  });

  it('does not let parents redeem or children decide', async () => {
    const { fam, ivy, movie } = await setup(50);
    expect((await fam.api.post(`/api/v1/rewards/${movie.id}/redeem`)).status).toBe(403);
    const req = await ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`);
    expect((await ivy.api.post(`/api/v1/redemptions/${req.body.id}/approve`)).status).toBe(403);
  });

  it('never over-spends under concurrent requests', async () => {
    const { fam, ivy, movie } = await setup(40); // enough for exactly one 30-point reward
    const results = await Promise.all(
      Array.from({ length: 5 }, () => ivy.api.post(`/api/v1/rewards/${movie.id}/redeem`)),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 422)).toHaveLength(4);
    expect((await ivyBalance(fam, ivy.id)).available).toBe(10);
  });
});
