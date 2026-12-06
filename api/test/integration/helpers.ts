import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { createDb, type Database } from '../../src/db/client.js';
import { todayIn, addDays } from '../../src/lib/dates.js';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://chorewheel:chorewheel@localhost:5432/chorewheel_test';

export interface TestContext {
  app: FastifyInstance;
  db: Database;
  close: () => Promise<void>;
}

export async function createTestApp(authRateLimit = 1000): Promise<TestContext> {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  const app = await buildApp({
    db,
    authRateLimit,
    config: {
      JWT_SECRET: 'test-secret-test-secret-test-secret-123',
      JWT_TTL: '1h',
      CORS_ORIGINS: ['http://localhost:8081'],
      LOG_LEVEL: 'silent',
      NODE_ENV: 'test',
    },
  });
  await app.ready();
  return {
    app,
    db,
    close: async () => {
      await app.close();
      await pool.end();
    },
  };
}

export async function resetDb(db: Database): Promise<void> {
  await db.execute(
    sql`truncate points_ledger, redemptions, rewards, tasks, chore_assignees, chores, members, households restart identity cascade`,
  );
}

/** Tests create households in UTC, so "today" is the UTC date. */
export const today = () => todayIn('UTC');
export const inDays = (n: number) => addDays(today(), n);

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = any;

export function client(app: FastifyInstance, token?: string) {
  const call = async (method: Method, url: string, payload?: unknown) => {
    const res = await app.inject({
      method,
      url,
      payload: payload as Record<string, unknown> | undefined,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    return { status: res.statusCode, body: (res.body ? res.json() : null) as Json };
  };
  return {
    get: (url: string) => call('GET', url),
    post: (url: string, body?: unknown) => call('POST', url, body ?? {}),
    patch: (url: string, body: unknown) => call('PATCH', url, body),
    delete: (url: string) => call('DELETE', url),
  };
}

let counter = 0;

export async function signupFamily(app: FastifyInstance, name = 'Parent') {
  counter++;
  const res = await client(app).post('/api/v1/auth/signup', {
    householdName: `Family ${counter}`,
    displayName: name,
    email: `parent${counter}@example.com`,
    password: 'correct-horse',
    timezone: 'UTC',
  });
  if (res.status !== 201) throw new Error(`signup failed: ${JSON.stringify(res.body)}`);
  return {
    token: res.body.token as string,
    member: res.body.member,
    household: res.body.household,
    email: `parent${counter}@example.com`,
    api: client(app, res.body.token),
  };
}

export async function addKid(
  app: FastifyInstance,
  parentToken: string,
  inviteCode: string,
  displayName: string,
  pin = '1234',
) {
  const created = await client(app, parentToken).post('/api/v1/members', {
    role: 'child',
    displayName,
    pin,
  });
  if (created.status !== 201) throw new Error(`addKid failed: ${JSON.stringify(created.body)}`);
  const login = await client(app).post('/api/v1/auth/kid-login', {
    inviteCode,
    displayName,
    pin,
  });
  return {
    id: created.body.id as string,
    token: login.body.token as string,
    api: client(app, login.body.token),
  };
}
