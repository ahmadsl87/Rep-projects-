/**
 * Driver for the desktop app. Each call becomes a Tauri command handled by
 * rusqlite in the Rust core, which holds one connection per open company file.
 *
 * `invoke` is injected (normally `invoke` from @tauri-apps/api/core) so this
 * module has no Tauri dependency and its IPC contract can be tested in Node.
 *
 * Command contract (apps/desktop/src-tauri/src/lib.rs). Every command also
 * takes `handle`: "company" (the open company file) or "app" (progress database).
 *   db_query { sql, params, handle }  → rows (array of objects)
 *   db_run   { sql, params, handle }  → null
 *   db_batch { statements, handle }   → null (one BEGIN IMMEDIATE … COMMIT)
 *   db_exec  { script, handle }       → null
 *   db_close { handle }               → null
 * Errors are rejected with the SQLite error message as a string.
 */
import { toDbError, type SqlDriver, type SqlRow, type SqlStatement, type SqlValue } from '../driver';

export type InvokeFn = (command: string, args: Record<string, unknown>) => Promise<unknown>;

/** BigInt and binary values cannot cross the JSON IPC boundary as-is. */
function encode(params: readonly SqlValue[] = []): unknown[] {
  return params.map((p) => {
    if (typeof p === 'bigint') {
      if (p > BigInt(Number.MAX_SAFE_INTEGER) || p < BigInt(Number.MIN_SAFE_INTEGER)) throw new RangeError('Integer parameter out of safe range');
      return Number(p);
    }
    if (p instanceof Uint8Array) return { $blob: Array.from(p) };
    return p;
  });
}

export class TauriDriver implements SqlDriver {
  constructor(
    private readonly invoke: InvokeFn,
    readonly handle: 'company' | 'app' = 'company',
  ) {}

  private async call<T>(command: string, args: Record<string, unknown>): Promise<T> {
    try {
      return (await this.invoke(command, { ...args, handle: this.handle })) as T;
    } catch (e) {
      throw toDbError(e instanceof Error ? e : new Error(String(e)));
    }
  }

  async query<T = SqlRow>(sql: string, params?: readonly SqlValue[]): Promise<T[]> {
    return this.call<T[]>('db_query', { sql, params: encode(params) });
  }

  async run(sql: string, params?: readonly SqlValue[]): Promise<void> {
    await this.call('db_run', { sql, params: encode(params) });
  }

  async batch(statements: readonly SqlStatement[]): Promise<void> {
    await this.call('db_batch', { statements: statements.map((s) => ({ sql: s.sql, params: encode(s.params) })) });
  }

  async exec(script: string): Promise<void> {
    await this.call('db_exec', { script });
  }

  async close(): Promise<void> {
    await this.call('db_close', {});
  }
}
