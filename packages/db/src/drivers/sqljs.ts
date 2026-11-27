/**
 * Driver for sql.js (SQLite compiled to WebAssembly). Used by the browser
 * preview of the app and by its end-to-end tests. The database lives in
 * memory, and `exportBytes()` produces a normal company file.
 *
 * The sql.js `Database` is injected, so this package does not depend on sql.js.
 */
import { toDbError, type SqlDriver, type SqlRow, type SqlStatement, type SqlValue } from '../driver';

type BindValue = string | number | null | Uint8Array;

/** The subset of the sql.js Database API this driver uses. */
export interface SqlJsDatabase {
  exec(sql: string): unknown;
  run(sql: string, params?: BindValue[]): unknown;
  prepare(sql: string): {
    bind(params?: BindValue[]): boolean;
    step(): boolean;
    getAsObject(): Record<string, BindValue>;
    free(): boolean;
  };
  export(): Uint8Array;
  close(): void;
}

const bindable = (params: readonly SqlValue[] = []): BindValue[] =>
  params.map((p) => {
    if (typeof p === 'bigint') {
      if (p > BigInt(Number.MAX_SAFE_INTEGER) || p < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Integer parameter out of safe range');
      return Number(p);
    }
    return p;
  });

export class SqlJsDriver implements SqlDriver {
  constructor(private readonly db: SqlJsDatabase) {
    db.exec('PRAGMA foreign_keys = ON');
  }

  async query<T = SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]> {
    try {
      const stmt = this.db.prepare(sql);
      try {
        stmt.bind(bindable(params));
        const rows: T[] = [];
        while (stmt.step()) rows.push(stmt.getAsObject() as T);
        return rows;
      } finally {
        stmt.free();
      }
    } catch (e) {
      throw toDbError(e);
    }
  }

  async run(sql: string, params?: readonly SqlValue[]): Promise<void> {
    try {
      this.db.run(sql, bindable(params));
    } catch (e) {
      throw toDbError(e);
    }
  }

  async batch(statements: readonly SqlStatement[]): Promise<void> {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const s of statements) this.db.run(s.sql, bindable(s.params));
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

  /**
   * The whole database as company-file bytes. sql.js reopens the database
   * while exporting, which resets connection settings, so foreign keys are
   * switched back on afterwards.
   */
  exportBytes(): Uint8Array {
    const bytes = this.db.export();
    this.db.exec('PRAGMA foreign_keys = ON');
    return bytes;
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
