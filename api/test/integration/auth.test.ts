import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  addKid,
  client,
  createTestApp,
  resetDb,
  signupFamily,
  type TestContext,
} from './helpers.js';

let ctx: TestContext;
beforeAll(async () => {
  ctx = await createTestApp();
});
afterAll(() => ctx.close());
beforeEach(() => resetDb(ctx.db));

describe('signup', () => {
  it('creates a household, a parent and returns a token', async () => {
    const res = await client(ctx.app).post('/api/v1/auth/signup', {
      householdName: 'The Rivera Family',
      displayName: 'Ana',
      email: 'Ana@Example.com',
      password: 'correct-horse',
      timezone: 'Europe/Madrid',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.member).toMatchObject({ role: 'parent', email: 'ana@example.com' });
    expect(res.body.household.inviteCode).toMatch(/^[A-Z]+-\d{4}$/);
    expect(res.body.household.timezone).toBe('Europe/Madrid');
    expect(res.body.member).not.toHaveProperty('passwordHash');
  });

  it('rejects a duplicate email regardless of case', async () => {
    const fam = await signupFamily(ctx.app);
    const res = await client(ctx.app).post('/api/v1/auth/signup', {
      householdName: 'Other',
      displayName: 'X',
      email: fam.email.toUpperCase(),
      password: 'correct-horse',
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('conflict');
  });

  it('reports field-level validation errors', async () => {
    const res = await client(ctx.app).post('/api/v1/auth/signup', {
      householdName: '',
      displayName: 'A',
      email: 'not-an-email',
      password: 'short',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(Object.keys(res.body.error.fields)).toEqual(
      expect.arrayContaining(['householdName', 'email', 'password']),
    );
  });

  it('rejects unknown time zones', async () => {
    const res = await client(ctx.app).post('/api/v1/auth/signup', {
      householdName: 'Tz',
      displayName: 'A',
      email: 'tz@example.com',
      password: 'correct-horse',
      timezone: 'Nowhere/Land',
    });
    expect(res.status).toBe(400);
    expect(res.body.error.fields.timezone).toBeDefined();
  });
});

describe('login', () => {
  it('signs a parent in with email and password', async () => {
    const fam = await signupFamily(ctx.app);
    const res = await client(ctx.app).post('/api/v1/auth/login', {
      email: fam.email,
      password: 'correct-horse',
    });
    expect(res.status).toBe(200);
    expect(res.body.member.id).toBe(fam.member.id);
  });

  it('gives the same answer for a wrong password and an unknown email', async () => {
    const fam = await signupFamily(ctx.app);
    const wrong = await client(ctx.app).post('/api/v1/auth/login', {
      email: fam.email,
      password: 'nope-nope',
    });
    const unknown = await client(ctx.app).post('/api/v1/auth/login', {
      email: 'ghost@example.com',
      password: 'nope-nope',
    });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
  });

  it('signs a child in with family code, name and PIN (case-insensitive)', async () => {
    const fam = await signupFamily(ctx.app);
    await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Maya', '4321');
    const res = await client(ctx.app).post('/api/v1/auth/kid-login', {
      inviteCode: fam.household.inviteCode.toLowerCase(),
      displayName: 'maya',
      pin: '4321',
    });
    expect(res.status).toBe(200);
    expect(res.body.member).toMatchObject({ role: 'child', displayName: 'Maya' });
    expect(res.body.household.inviteCode).toBe('');
  });

  it('refuses a wrong PIN', async () => {
    const fam = await signupFamily(ctx.app);
    await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Maya', '4321');
    const res = await client(ctx.app).post('/api/v1/auth/kid-login', {
      inviteCode: fam.household.inviteCode,
      displayName: 'Maya',
      pin: '0000',
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('invalid_credentials');
  });
});

describe('protected routes', () => {
  it('require a valid bearer token', async () => {
    expect((await client(ctx.app).get('/api/v1/me')).status).toBe(401);
    expect((await client(ctx.app, 'garbage').get('/api/v1/me')).status).toBe(401);
  });

  it('return the current member', async () => {
    const fam = await signupFamily(ctx.app, 'Jordan');
    const res = await fam.api.get('/api/v1/me');
    expect(res.status).toBe(200);
    expect(res.body.member.displayName).toBe('Jordan');
  });

  it('stop accepting the token of a removed member', async () => {
    const fam = await signupFamily(ctx.app);
    const kid = await addKid(ctx.app, fam.token, fam.household.inviteCode, 'Sam');
    expect((await kid.api.get('/api/v1/me')).status).toBe(200);
    expect((await fam.api.delete(`/api/v1/members/${kid.id}`)).status).toBe(204);
    expect((await kid.api.get('/api/v1/me')).status).toBe(401);
  });
});

describe('rate limiting', () => {
  it('throttles repeated sign-in attempts', async () => {
    const limited = await createTestApp(3);
    try {
      const attempt = () =>
        client(limited.app).post('/api/v1/auth/kid-login', {
          inviteCode: 'NOPE-0000',
          displayName: 'x',
          pin: '1234',
        });
      const statuses = [];
      for (let i = 0; i < 4; i++) statuses.push((await attempt()).status);
      expect(statuses).toEqual([401, 401, 401, 429]);
    } finally {
      await limited.close();
    }
  });
});
