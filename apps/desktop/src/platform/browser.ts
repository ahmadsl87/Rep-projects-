/**
 * Browser preview: the company lives in memory (sql.js / WebAssembly).
 * Opening reads a file the user picks; backup downloads a .llco copy.
 * Used for development and the end-to-end tests. The desktop app uses rusqlite.
 */
import { AppDatabase, SqlJsDriver, type SqlStatement, type SqlValue } from '@ledgerlab/db';
import initSqlJs, { type SqlJsStatic } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { createInDriver, inspectAndOpen, newSessionId } from './common';
import { OpenError, type NewCompanyOptions, type Platform, type Session } from './types';

let sqlPromise: Promise<SqlJsStatic> | null = null;
const sql = () => (sqlPromise ??= initSqlJs({ locateFile: () => wasmUrl }));

const drivers = new WeakMap<Session, SqlJsDriver>();

function pickFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.llco,application/x-sqlite3,application/octet-stream';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

const safeName = (name: string) => name.replace(/[^\p{L}\p{N} _.-]+/gu, '').trim() || 'company';

const APP_DB_KEY = 'ledgerlab.appdb';

const toBase64 = (bytes: Uint8Array) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromBase64 = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** App database for the browser preview: sql.js, saved to localStorage after every write. */
class PersistingDriver extends SqlJsDriver {
  private save() {
    try {
      localStorage.setItem(APP_DB_KEY, toBase64(this.exportBytes()));
    } catch {
      /* storage unavailable or full: progress lasts for this tab only */
    }
  }
  override async run(sql: string, params?: readonly SqlValue[]) {
    await super.run(sql, params);
    this.save();
  }
  override async batch(statements: readonly SqlStatement[]) {
    await super.batch(statements);
    this.save();
  }
  override async exec(script: string) {
    await super.exec(script);
    this.save();
  }
}

export const browserPlatform: Platform = {
  kind: 'browser',

  async createCompany(options: NewCompanyOptions) {
    const SQL = await sql();
    const driver = new SqlJsDriver(new SQL.Database());
    const file = await createInDriver(driver, options);
    const session: Session = { id: newSessionId(), file, label: options.name, persistent: false };
    drivers.set(session, driver);
    return session;
  },

  async openCompany() {
    const picked = await pickFile();
    if (!picked) return null;
    const SQL = await sql();
    let driver: SqlJsDriver;
    try {
      driver = new SqlJsDriver(new SQL.Database(new Uint8Array(await picked.arrayBuffer())));
    } catch {
      throw new OpenError('This is not a LedgerLab company file.', ['The file could not be read as a database.']);
    }
    const file = await inspectAndOpen(driver);
    const info = await file.company();
    const session: Session = { id: newSessionId(), file, label: info.name, persistent: false };
    drivers.set(session, driver);
    return session;
  },

  async saveFile({ defaultName, data }) {
    const url = URL.createObjectURL(new Blob([data as BlobPart]));
    const a = document.createElement('a');
    a.href = url;
    a.download = defaultName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return defaultName;
  },

  openTextFile({ extensions }) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = extensions.map((e) => `.${e}`).join(',');
      input.addEventListener('change', async () => {
        const f = input.files?.[0];
        resolve(f ? { name: f.name, text: await f.text() } : null);
      }, { once: true });
      input.addEventListener('cancel', () => resolve(null), { once: true });
      input.click();
    });
  },

  async backup(session) {
    const driver = drivers.get(session);
    if (!driver) throw new Error('No open database for this session');
    const bytes = driver.exportBytes();
    const name = `${safeName(session.label)} ${new Date().toISOString().slice(0, 10)}.llco`;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/x-sqlite3' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return name;
  },

  async closeCompany(session) {
    await session.file.close();
    drivers.delete(session);
  },

  async openAppDatabase() {
    const SQL = await sql();
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(APP_DB_KEY);
    } catch {
      /* storage unavailable */
    }
    let db;
    try {
      db = saved ? new SQL.Database(fromBase64(saved)) : new SQL.Database();
    } catch {
      db = new SQL.Database(); // unreadable saved copy: start fresh
    }
    return AppDatabase.open(new PersistingDriver(db));
  },
};
