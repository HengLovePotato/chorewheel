import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { addKid, createTestApp, resetDb, signupFamily, type TestContext } from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

describe('members', () => {
  it('lets a parent add children and co-parents', async () => {
    const fam = await signupFamily(ctx.app);
    const kid = await fam.api.post('/api/v1/members', {
      displayName: 'Ivy',
      pin: '1234',
      color: '#22C55E',
    });
    expect(kid.status).toBe(201);
    expect(kid.body).toMatchObject({ role: 'child', displayName: 'Ivy', color: '#22C55E' });

    const coParent = await fam.api.post('/api/v1/members', {
      role: 'parent',
      displayName: 'Sam',
      email: 'sam@example.com',
      password: 'correct-horse',
    });
    expect(coParent.status).toBe(201);

    const household = await fam.api.get('/api/v1/household');
    expect(household.body.members).toHaveLength(3);
  });

  it('requires a PIN for children and credentials for parents', async () => {
    const fam = await signupFamily(ctx.app);
    const noPin = await fam.api.post('/api/v1/members', { displayName: 'Ivy' });
    expect(noPin.status).toBe(400);
    expect(noPin.body.error.fields.pin).toBeDefined();
    const noEmail = await fam.api.post('/api/v1/members', { role: 'parent', displayName: 'P' });
    expect(noEmail.status).toBe(400);
  });

  it('rejects duplicate names within a family (case-insensitive)', async () => {
    const fam = await signupFamily(ctx.app);
    await fam.api.post('/api/v1/members', { displayName: 'Ivy', pin: '1234' });
    const dup = await fam.api.post('/api/v1/members', { displayName: 'IVY', pin: '9999' });
    expect(dup.status).toBe(409);
  });

  it('does not let children manage members', async () => {
    const fam = await signupFamily(ctx.app);
    const kid = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
    expect((await kid.api.post('/api/v1/members', { displayName: 'X', pin: '1111' })).status).toBe(
      403,
    );
    expect((await kid.api.delete(`/api/v1/members/${fam.member.id}`)).status).toBe(403);
  });

  it('hides the family code and parent emails from children', async () => {
    const fam = await signupFamily(ctx.app);
    const kid = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
    const res = await kid.api.get('/api/v1/household');
    expect(res.body.household.inviteCode).toBe('');
    const parent = res.body.members.find((m: { role: string }) => m.role === 'parent');
    expect(parent.email).toBeNull();
  });

  it('lets a child rename themselves but not reset their own PIN', async () => {
    const fam = await signupFamily(ctx.app);
    const kid = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
    expect((await kid.api.patch(`/api/v1/members/${kid.id}`, { color: '#000000' })).status).toBe(
      200,
    );
    expect((await kid.api.patch(`/api/v1/members/${kid.id}`, { pin: '0000' })).status).toBe(403);
    expect((await fam.api.patch(`/api/v1/members/${kid.id}`, { pin: '0000' })).status).toBe(200);
  });

  it('stops a parent removing themselves', async () => {
    const fam = await signupFamily(ctx.app);
    const res = await fam.api.delete(`/api/v1/members/${fam.member.id}`);
    expect(res.status).toBe(409);
  });

  it('keeps households isolated from each other', async () => {
    const a = await signupFamily(ctx.app);
    const b = await signupFamily(ctx.app);
    const kidA = await addKid(ctx.app, a.token, a.household.inviteCode, 'Ivy');
    expect((await b.api.patch(`/api/v1/members/${kidA.id}`, { color: '#111111' })).status).toBe(
      404,
    );
    expect((await b.api.get(`/api/v1/members/${kidA.id}/ledger`)).status).toBe(404);
    const roster = await b.api.get('/api/v1/household');
    expect(roster.body.members).toHaveLength(1);
  });

  it('only shows a child their own points history', async () => {
    const fam = await signupFamily(ctx.app);
    const ivy = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Ivy');
    const max = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Max');
    expect((await ivy.api.get(`/api/v1/members/${ivy.id}/ledger`)).status).toBe(200);
    expect((await ivy.api.get(`/api/v1/members/${max.id}/ledger`)).status).toBe(403);
  });
});
