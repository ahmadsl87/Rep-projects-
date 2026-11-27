/**
 * Append-only audit log with a SHA-256 hash chain.
 *
 * Each row's hash covers its own content plus the previous row's hash, so
 * editing or deleting any row outside the app breaks the chain from that
 * point on. Database triggers block UPDATE and DELETE inside the app. The
 * chain makes tampering by other tools *detectable*; it cannot prevent it.
 */
import type { SqlDriver, SqlStatement } from './driver';

export type AuditAction =
  | 'company_create'
  | 'account_add'
  | 'account_update'
  | 'fiscal_year_add'
  | 'draft_save'
  | 'draft_delete'
  | 'post'
  | 'void'
  | 'period_close'
  | 'period_reopen'
  | 'period_lock'
  | 'year_close'
  | 'contact_add'
  | 'item_add'
  | 'document_post'
  | 'asset_add';

export interface AuditRecord {
  seq: number;
  at: string;
  userName: string;
  action: AuditAction;
  entity: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  prevHash: string | null;
  hash: string;
}

export interface AuditHead {
  seq: number;
  hash: string | null;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function payload(r: Omit<AuditRecord, 'hash' | 'before' | 'after'> & { beforeJson: string | null; afterJson: string | null }): string {
  return JSON.stringify([r.prevHash, r.seq, r.at, r.userName, r.action, r.entity, r.entityId, r.beforeJson, r.afterJson]);
}

/**
 * Builds audit rows for a transaction. Rows are chained in memory; call
 * `commit()` only after the batch that contains them succeeded.
 */
export class AuditWriter {
  private pending: AuditHead;

  constructor(private head: AuditHead) {
    this.pending = { ...head };
  }

  async statement(input: {
    at: string;
    userName: string;
    action: AuditAction;
    entity: string;
    entityId: string | null;
    before?: unknown;
    after?: unknown;
  }): Promise<SqlStatement> {
    const seq = this.pending.seq + 1;
    const beforeJson = input.before === undefined ? null : JSON.stringify(input.before);
    const afterJson = input.after === undefined ? null : JSON.stringify(input.after);
    const prevHash = this.pending.hash;
    const hash = await sha256Hex(payload({ seq, at: input.at, userName: input.userName, action: input.action, entity: input.entity, entityId: input.entityId, prevHash, beforeJson, afterJson }));
    this.pending = { seq, hash };
    return {
      sql: `INSERT INTO audit_log (seq, at, user_name, action, entity, entity_id, before_json, after_json, prev_hash, hash)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [seq, input.at, input.userName, input.action, input.entity, input.entityId, beforeJson, afterJson, prevHash, hash],
    };
  }

  /** Make the pending chain head current (after a successful batch). */
  commit(): AuditHead {
    this.head = { ...this.pending };
    return this.head;
  }

  /** Discard pending rows (after a failed batch). */
  rollback(): void {
    this.pending = { ...this.head };
  }
}

interface AuditRow {
  seq: number;
  at: string;
  user_name: string;
  action: AuditAction;
  entity: string;
  entity_id: string | null;
  before_json: string | null;
  after_json: string | null;
  prev_hash: string | null;
  hash: string;
}

export async function readAuditHead(driver: SqlDriver): Promise<AuditHead> {
  const rows = await driver.query<{ seq: number; hash: string }>('SELECT seq, hash FROM audit_log ORDER BY seq DESC LIMIT 1');
  const top = rows[0];
  return top ? { seq: top.seq, hash: top.hash } : { seq: 0, hash: null };
}

export async function readAuditLog(driver: SqlDriver, options: { entityId?: string; limit?: number } = {}): Promise<AuditRecord[]> {
  const where = options.entityId !== undefined ? 'WHERE entity_id = ?' : '';
  const params = options.entityId !== undefined ? [options.entityId] : [];
  const limit = options.limit !== undefined ? `LIMIT ${Math.max(0, Math.floor(options.limit))}` : '';
  const rows = await driver.query<AuditRow>(`SELECT * FROM audit_log ${where} ORDER BY seq ${limit}`, params);
  return rows.map((r) => ({
    seq: r.seq,
    at: r.at,
    userName: r.user_name,
    action: r.action,
    entity: r.entity,
    entityId: r.entity_id,
    before: r.before_json === null ? null : JSON.parse(r.before_json),
    after: r.after_json === null ? null : JSON.parse(r.after_json),
    prevHash: r.prev_hash,
    hash: r.hash,
  }));
}

export interface AuditVerification {
  ok: boolean;
  entries: number;
  /** First sequence number where the chain is broken, if any. */
  brokenAtSeq?: number;
  reason?: string;
}

/** Recompute every hash and check the chain links. */
export async function verifyAuditChain(driver: SqlDriver): Promise<AuditVerification> {
  const rows = await driver.query<AuditRow>('SELECT * FROM audit_log ORDER BY seq');
  let prev: string | null = null;
  let expectedSeq = 1;
  for (const r of rows) {
    const fail = (reason: string): AuditVerification => ({ ok: false, entries: rows.length, brokenAtSeq: r.seq, reason });
    if (r.seq !== expectedSeq) return fail(`sequence gap: expected ${expectedSeq}, found ${r.seq}`);
    if (r.prev_hash !== prev) return fail('previous-hash link does not match');
    const recomputed = await sha256Hex(
      payload({ seq: r.seq, at: r.at, userName: r.user_name, action: r.action, entity: r.entity, entityId: r.entity_id, prevHash: r.prev_hash, beforeJson: r.before_json, afterJson: r.after_json }),
    );
    if (recomputed !== r.hash) return fail('row content does not match its hash');
    prev = r.hash;
    expectedSeq++;
  }
  return { ok: true, entries: rows.length };
}
