import { describe, expect, it } from 'vitest';
import { COMPANY_MIGRATIONS, COMPANY_SCHEMA_VERSION, migrate, SchemaTooNewError, schemaVersion } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';

describe('migrate', () => {
  it('creates the schema on an empty database and records the version', async () => {
    const d = new NodeSqliteDriver();
    expect(await schemaVersion(d)).toBe(0);
    expect(await migrate(d, COMPANY_MIGRATIONS)).toEqual({ from: 0, to: COMPANY_SCHEMA_VERSION });
    const tables = (await d.query<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")).map((r) => r.name);
    expect(tables).toEqual(
      expect.arrayContaining(['accounts', 'audit_log', 'company', 'fiscal_years', 'journal_entries', 'journal_lines', 'periods', 'schema_migrations', 'settings']),
    );
    const triggers = await d.query("SELECT name FROM sqlite_master WHERE type = 'trigger'");
    expect(triggers.length).toBeGreaterThanOrEqual(15);
  });

  it('is idempotent', async () => {
    const d = new NodeSqliteDriver();
    await migrate(d, COMPANY_MIGRATIONS);
    expect(await migrate(d, COMPANY_MIGRATIONS)).toEqual({ from: COMPANY_SCHEMA_VERSION, to: COMPANY_SCHEMA_VERSION });
  });

  it('applies only pending migrations', async () => {
    const d = new NodeSqliteDriver();
    await migrate(d, COMPANY_MIGRATIONS);
    const next = [...COMPANY_MIGRATIONS, { version: COMPANY_SCHEMA_VERSION + 1, name: 'add notes', sql: 'CREATE TABLE notes_test (id TEXT PRIMARY KEY);' }];
    expect(await migrate(d, next)).toEqual({ from: COMPANY_SCHEMA_VERSION, to: COMPANY_SCHEMA_VERSION + 1 });
    expect(await d.query("SELECT name FROM sqlite_master WHERE name = 'notes_test'")).toHaveLength(1);
  });

  it('rolls back a failing migration completely', async () => {
    const d = new NodeSqliteDriver();
    await migrate(d, COMPANY_MIGRATIONS);
    const bad = [...COMPANY_MIGRATIONS, { version: COMPANY_SCHEMA_VERSION + 1, name: 'broken', sql: 'CREATE TABLE half_done (id TEXT); THIS IS NOT SQL;' }];
    await expect(migrate(d, bad)).rejects.toThrow();
    expect(await schemaVersion(d)).toBe(COMPANY_SCHEMA_VERSION);
    expect(await d.query("SELECT name FROM sqlite_master WHERE name = 'half_done'")).toHaveLength(0);
  });

  it('refuses to open a file from a newer app version', async () => {
    const d = new NodeSqliteDriver();
    await migrate(d, COMPANY_MIGRATIONS);
    await d.run("INSERT INTO schema_migrations VALUES (99, 'future', '2030-01-01')");
    await expect(migrate(d, COMPANY_MIGRATIONS)).rejects.toBeInstanceOf(SchemaTooNewError);
  });

  it('requires migrations to be numbered in order', async () => {
    await expect(migrate(new NodeSqliteDriver(), [{ version: 2, name: 'x', sql: '' }])).rejects.toThrow(/numbered/);
  });
});
