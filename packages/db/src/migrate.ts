/** Forward-only schema migrations. */
import { DbError, type SqlDriver } from './driver';

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export class SchemaTooNewError extends DbError {
  constructor(readonly fileVersion: number, readonly appVersion: number) {
    super(
      `This company file was created by a newer version of LedgerLab (schema ${fileVersion}; this app supports up to ${appVersion}). Update the app to open it.`,
      'SCHEMA_TOO_NEW',
    );
    this.name = 'SchemaTooNewError';
  }
}

export async function schemaVersion(driver: SqlDriver): Promise<number> {
  const exists = await driver.query<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'schema_migrations'");
  if ((exists[0]?.n ?? 0) === 0) return 0;
  const rows = await driver.query<{ v: number | null }>('SELECT MAX(version) AS v FROM schema_migrations');
  return rows[0]?.v ?? 0;
}

/**
 * Apply pending migrations in order, each in its own transaction. A failed
 * migration is rolled back completely and the error is rethrown.
 */
export async function migrate(
  driver: SqlDriver,
  migrations: readonly Migration[],
  now: () => string = () => new Date().toISOString(),
): Promise<{ from: number; to: number }> {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) throw new Error(`Migrations must be numbered 1..n in order; found ${m.version} at position ${i + 1}`);
  });
  const latest = migrations.length;
  const from = await schemaVersion(driver);
  if (from > latest) throw new SchemaTooNewError(from, latest);

  if (from === 0) {
    await driver.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');
  }
  for (const m of migrations.slice(from)) {
    await driver.exec('BEGIN IMMEDIATE');
    try {
      await driver.exec(m.sql);
      await driver.run('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)', [m.version, m.name, now()]);
      await driver.exec('COMMIT');
    } catch (e) {
      await driver.exec('ROLLBACK');
      throw e;
    }
  }
  return { from, to: latest };
}
