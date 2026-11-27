/** The general journal: entries in order, credits indented, with filters and voiding. */
import { ENTRY_TYPES, findPeriod, voidBlocker, type Chart, type Issue, type Period, type PostedEntry } from '@ledgerlab/engine';
import { useMemo, useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Issues } from '../../components/Issues';
import { useToast } from '../../components/Toast';
import { ENTRY_TYPE_LABEL, formatDate, useAccountLabel, useMoney } from '../../lib/format';
import { useCompanyMutation } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

export function JournalList({ chart, entries, periods }: { chart: Chart; entries: PostedEntry[]; periods: Period[] }) {
  const { fmt } = useMoney();
  const label = useAccountLabel();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [type, setType] = useState<string>('all');
  const [q, setQ] = useState('');
  const [voiding, setVoiding] = useState<PostedEntry | null>(null);

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    return entries.filter(
      (e) =>
        (!from || e.date >= from) &&
        (!to || e.date <= to) &&
        (type === 'all' || e.entryType === type) &&
        (!query || (e.memo ?? '').toLowerCase().includes(query) || String(e.entryNo) === query || e.lines.some((l) => (chart.get(l.accountId)?.name ?? '').toLowerCase().includes(query))),
    );
  }, [entries, from, to, type, q, chart]);

  const totals = shown.reduce((s, e) => s + e.lines.reduce((t, l) => t + l.debit, 0), 0);

  return (
    <div className="card">
      <div className="card-head row wrap">
        <label className="field"><span>From</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>To</span><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="field">
          <span>Type</span>
          <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">All types</option>
            {ENTRY_TYPES.map((t) => <option key={t} value={t}>{ENTRY_TYPE_LABEL[t]}</option>)}
          </select>
        </label>
        <label className="field" style={{ flex: 1, minWidth: 180 }}><span>Search</span><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Entry no., explanation or account" /></label>
      </div>
      {shown.length === 0 ? (
        <div className="empty"><Icon name="journal" size={28} /><p>No entries match.</p></div>
      ) : (
        <div className="table-wrap">
          <table className="grid" aria-label="General journal">
            <thead>
              <tr>
                <th style={{ width: 110 }}>Date</th>
                <th style={{ width: 56 }}>No.</th>
                <th>Account and explanation</th>
                <th className="num" style={{ width: 130 }}>Debit</th>
                <th className="num" style={{ width: 130 }}>Credit</th>
                <th style={{ width: 70 }}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            {shown.map((e) => {
              const isVoid = e.status === 'void';
              return (
                <tbody key={e.id} data-entry={e.entryNo}>
                  {e.lines.map((l, i) => {
                    const a = chart.get(l.accountId);
                    return (
                      <tr key={i} className={isVoid ? 'void' : undefined}>
                        <td className="nowrap">{i === 0 ? formatDate(e.date) : ''}</td>
                        <td>{i === 0 ? e.entryNo : ''}</td>
                        <td className={l.credit > 0 ? 'indent' : undefined}>{a ? label(a) : l.accountId}{l.memo ? <span className="muted small"> · {l.memo}</span> : null}</td>
                        <td className="num">{fmt(l.debit, { blankZero: true })}</td>
                        <td className="num">{fmt(l.credit, { blankZero: true })}</td>
                        <td />
                      </tr>
                    );
                  })}
                  <tr className={`sub${isVoid ? ' void' : ''}`}>
                    <td />
                    <td />
                    <td className="memo">
                      <span className="row wrap" style={{ gap: 6 }}>
                        {e.entryType !== 'standard' && <span className={`badge ${e.entryType}`}>{ENTRY_TYPE_LABEL[e.entryType]}</span>}
                        {isVoid && <span className="badge void">Void</span>}
                        <em className="muted">{e.memo ?? ''}</em>
                      </span>
                    </td>
                    <td colSpan={2} />
                    <td>
                      {!voidBlocker(e) && (
                        <button className="btn btn-sm btn-ghost btn-danger" onClick={() => setVoiding(e)} aria-label={`Void entry ${e.entryNo}`}>Void</button>
                      )}
                    </td>
                  </tr>
                </tbody>
              );
            })}
            <tfoot>
              <tr>
                <td colSpan={3}>{shown.length} entr{shown.length === 1 ? 'y' : 'ies'}</td>
                <td className="num">{fmt(totals)}</td>
                <td className="num">{fmt(totals)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <VoidDialog entry={voiding} periods={periods} onClose={() => setVoiding(null)} />
    </div>
  );
}

function VoidDialog({ entry, periods, onClose }: { entry: PostedEntry | null; periods: Period[]; onClose: () => void }) {
  const session = useOpenSession();
  const toast = useToast();
  const originalOpen = entry ? findPeriod(periods, entry.date)?.status === 'open' : false;
  const firstOpen = periods.find((p) => p.status === 'open');
  const [date, setDate] = useState('');
  const effectiveDate = date || (entry ? (originalOpen ? entry.date : firstOpen?.startDate ?? entry.date) : '');
  const voidIt = useCompanyMutation(() => session.file.void(entry!.id, { date: effectiveDate }));
  const [errors, setErrors] = useState<Issue[]>([]);

  const confirm = async () => {
    const r = await voidIt.mutateAsync(undefined);
    if (r.ok) {
      toast(`Entry #${entry!.entryNo} voided by reversing entry #${r.entry.entryNo}`);
      setDate('');
      setErrors([]);
      onClose();
    } else setErrors(r.errors);
  };

  return (
    <Dialog
      open={entry !== null}
      title={`Void entry #${entry?.entryNo ?? ''}`}
      onClose={() => { setDate(''); setErrors([]); onClose(); }}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => void confirm()} disabled={voidIt.isPending}>Void entry</button></>}
    >
      <p>Posted entries are never edited or deleted. Voiding posts a <strong>reversing entry</strong> that swaps every debit and credit, so the two entries cancel out and the audit trail shows both.</p>
      {!originalOpen && <p className="muted">The original entry’s period is closed, so the reversal must be dated in an open period.</p>}
      <label className="field" style={{ maxWidth: 200 }}>
        <span>Reversal date</span>
        <input className="input" type="date" value={effectiveDate} onChange={(e) => setDate(e.target.value)} />
      </label>
      <Issues errors={errors} />
    </Dialog>
  );
}
