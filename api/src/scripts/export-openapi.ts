/**
 * Writes the OpenAPI document generated from the live route schemas.
 *
 *   npm run openapi            # -> ../docs/openapi.yaml
 *   tsx src/scripts/export-openapi.ts out.json
 */
import { writeFile } from 'node:fs/promises';
import { stringify } from 'yaml';
import { buildApp } from '../app.js';
import { createDb } from '../db/client.js';

const out = process.argv[2] ?? 'openapi.yaml';
// No queries run while generating the spec, so the URL only needs to parse.
const { db, pool } = createDb('postgres://unused:unused@localhost:5432/unused');
const app = await buildApp({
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
const spec = app.swagger();
await writeFile(
  out,
  out.endsWith('.json') ? JSON.stringify(spec, null, 2) : stringify(spec, { lineWidth: 0 }),
);
await app.close();
await pool.end();
console.info(`OpenAPI spec written to ${out}`);
