/**
 * Writes the Cedar Lane company file used by the native smoke test
 * (apps/desktop/scripts/native-smoke.mjs). Skipped unless
 * LEDGERLAB_FIXTURE_PATH is set, e.g.:
 *   LEDGERLAB_FIXTURE_PATH=/tmp/cedar.llco pnpm --filter @ledgerlab/db exec vitest run test/nativeFixture.test.ts
 */
import { existsSync, rmSync } from 'node:fs';
import { CEDAR_LANE, CHART_TEMPLATES } from '@ledgerlab/content';
import { test } from 'vitest';
import { CompanyFile } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';

const path = process.env.LEDGERLAB_FIXTURE_PATH;

test.skipIf(!path)('write the native smoke-test company file', async () => {
  const p = path as string;
  for (const suffix of ['', '-wal', '-shm']) if (existsSync(p + suffix)) rmSync(p + suffix);
  const file = await CompanyFile.create(new NodeSqliteDriver(p), {
    name: CEDAR_LANE.name,
    accounts: CHART_TEMPLATES.service.accounts,
    chartTemplate: 'service',
    firstFiscalYearStart: CEDAR_LANE.firstFiscalYearStart,
    user: 'fixture',
  });
  for (const e of [...CEDAR_LANE.transactions, ...CEDAR_LANE.adjustments]) {
    const r = await file.post(e);
    if (!r.ok) throw new Error(r.errors.map((x) => x.message).join(' '));
  }
  await file.close();
});
