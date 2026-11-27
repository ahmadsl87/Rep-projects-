/**
 * Driver for Node's built-in SQLite module (Node 22.13+). Used by tests and
 * command-line tooling. It is not bundled into the desktop UI.
 */
import { DatabaseSync } from 'node:sqlite';
import { toDbError, type SqlDriver, type SqlRow, type SqlStatement, type SqlValue } from '../driver';

export interface NodeSqliteOptions {
  readOnly?: boolean;
}

export class NodeSqliteDriver implements SqlDriver {
  private readonly db: DatabaseSync;

  constructor(readonly path = ':memory:', options: NodeSqliteOptions = {}) {
    try {
      this.db = new DatabaseSync(path, { readOnly: options.readOnly ?? false });
      this.db.exec('PRAGMA foreign_keys = ON');
      if (path !== ':memory:' && !options.readOnly) this.db.exec('PRAGMA journal_mode = WAL');
    } catch (e) {
      throw toDbError(e);
    }
  }

  async query<T = SqlRow>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    try {
      return this.db.prepare(sql).all(...params) as T[];
    } catch (e) {
      throw toDbError(e);
    }
  }

  async run(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    try {
      this.db.prepare(sql).run(...params);
    } catch (e) {
      throw toDbError(e);
    }
  }

  async batch(statements: readonly SqlStatement[]): Promise<void> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const s of statements) this.db.prepare(s.sql).run(...(s.params ?? []));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw toDbError(e);
    }
  }

  async exec(script: string): Promise<void> {
    try {
      this.db.exec(script);
    } catch (e) {
      throw toDbError(e);
    }
  }

  async close(): Promise<void> {
    if (this.db.isOpen) this.db.close();
  }
}
