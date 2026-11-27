import type { AuditVerification } from '@ledgerlab/db';
import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { useAuditLog } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

const ACTION_LABEL: Record<string, string> = {
  company_create: 'Company created',
  account_add: 'Account added',
  account_update: 'Account changed',
  fiscal_year_add: 'Fiscal year added',
  draft_save: 'Draft saved',
  draft_delete: 'Draft deleted',
  post: 'Entry posted',
  void: 'Entry voided',
  period_close: 'Period closed',
  period_reopen: 'Period reopened',
  period_lock: 'Period locked',
  year_close: 'Fiscal year closed',
};

function summary(after: unknown): string {
  if (!after || typeof after !== 'object') return '';
  const a = after as Record<string, unknown>;
  if ('entryNo' in a && a.entryNo !== undefined) return `#${String(a.entryNo)} ${String(a.memo ?? '')}`;
  if ('code' in a && 'name' in a) return `${String(a.code)} ${String(a.name)}`;
  if ('status' in a) return `→ ${String(a.status)}`;
  if ('netIncome' in a) return `${String(a.closingEntries)} closing entries`;
  if ('startDate' in a) return `${String(a.startDate)} to ${String(a.endDate)}`;
  if ('name' in a) return String(a.name);
  return '';
}

export function AuditTab() {
  const session = useOpenSession();
  const { data: log = [] } = useAuditLog();
  const [check, setCheck] = useState<AuditVerification | null>(null);

  return (
    <div className="stack">
      <div className="page-header">
        <div className="titles">
          <h1>Audit trail</h1>
          <p className="muted">Every change to this company file, in order. Records can only be added, never edited or removed.</p>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => void session.file.verifyAuditChain().then(setCheck)}><Icon name="shield" size={16} /> Verify integrity</button>
      </div>
      {check && (
        <ul className="issues">
          {check.ok ? (
            <li className="issue ok"><Icon name="check" size={16} /><span>All {check.entries} records verified. Each record’s fingerprint (SHA-256 hash) matches its content and links to the previous one, so nothing has been altered outside LedgerLab.</span></li>
          ) : (
            <li className="issue error"><Icon name="alert" size={16} /><span className="issue-text">The audit trail was altered outside LedgerLab, starting at record {check.brokenAtSeq}: {check.reason}.</span></li>
          )}
        </ul>
      )}
      <div className="card table-wrap">
        <table className="grid" aria-label="Audit trail">
          <thead><tr><th style={{ width: 60 }}>#</th><th>When</th><th>User</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {[...log].reverse().map((r) => (
              <tr key={r.seq}>
                <td className="faint">{r.seq}</td>
                <td className="nowrap small">{new Date(r.at).toLocaleString()}</td>
                <td>{r.userName}</td>
                <td>{ACTION_LABEL[r.action] ?? r.action}</td>
                <td className="small">{summary(r.after)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
