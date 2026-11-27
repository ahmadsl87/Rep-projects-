/**
 * SqlDriver: the only way the app talks to SQLite.
 *
 * Two implementations:
 *  - NodeSqliteDriver (Node's built-in `node:sqlite`): tests and tooling.
 *  - TauriDriver: the desktop app, over IPC to rusqlite in the Rust core (M2).
 *
 * Both hold a single connection, so a `batch` really is one transaction.
 */

export type SqlValue = string | number | bigint | null | Uint8Array;
export type SqlRow = Record<string, SqlValue>;

export interface SqlStatement {
  sql: string;
  params?: readonly SqlValue[];
}

export interface SqlDriver {
  /** Run a read query and return all rows. */
  query<T = SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
  /** Run one statement outside an explicit transaction. */
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  /** Run all statements atomically (BEGIN IMMEDIATE … COMMIT, ROLLBACK on any failure). */
  batch(statements: readonly SqlStatement[]): Promise<void>;
  /** Run a multi-statement script without parameters (used for migrations). */
  exec(script: string): Promise<void>;
  close(): Promise<void>;
}

/**
 * A database error. `code` is set when a trigger raised one of our own codes
 * (e.g. "JE_IMMUTABLE"), so callers can explain it in plain language.
 */
export class DbError extends Error {
  readonly code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.name = 'DbError';
    this.code = code;
  }
}

const OWN_CODE = /^[A-Z][A-Z0-9_]{2,}$/;

export function toDbError(e: unknown): DbError {
  if (e instanceof DbError) return e;
  const message = e instanceof Error ? e.message : String(e);
  return new DbError(message, OWN_CODE.test(message) ? message : undefined);
}
