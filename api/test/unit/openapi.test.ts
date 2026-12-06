import { readFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../../src/app.js';
import { createDb } from '../../src/db/client.js';

let app: FastifyInstance;
let end: () => Promise<void>;

beforeAll(async () => {
  // Spec generation never touches the database.
  const { db, pool } = createDb('postgres://unused:unused@localhost:5432/unused');
  end = () => pool.end();
  app = await buildApp({
    db,
    config: {
      JWT_SECRET: 'x'.repeat(32),
      JWT_TTL: '7d',
      CORS_ORIGINS: [],
      LOG_LEVEL: 'silent',
      NODE_ENV: 'development',
    },
  });
  await app.ready();
});
afterAll(async () => {
  await app.close();
  await end();
});

describe('OpenAPI document', () => {
  it('documents every operation with a summary and tag', () => {
    const spec = app.swagger() as unknown as {
      paths: Record<string, Record<string, Record<string, unknown>>>;
    };
    const operations = Object.values(spec.paths).flatMap((ops) => Object.values(ops));
    expect(operations.length).toBeGreaterThanOrEqual(25);
    for (const op of operations) {
      expect(op.summary).toEqual(expect.any(String));
      expect(op.tags).toHaveLength(1);
    }
  });

  it('matches the committed docs/openapi.yaml (run `npm run openapi` if this fails)', async () => {
    const committed = parse(
      await readFile(new URL('../../../docs/openapi.yaml', import.meta.url), 'utf8'),
    );
    expect(committed).toEqual(JSON.parse(JSON.stringify(app.swagger())));
  });
});
