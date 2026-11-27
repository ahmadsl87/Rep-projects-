/**
 * Banking: reconcile a cash account with the bank statement. The Cash
 * ledger is listed; lines not yet on the statement become deposits in transit
 * and outstanding checks. Items only the bank has recorded are entered here
 * and posted as the book-side journal entries.
 */
import { accountLedger, bankReconciliation, type BankItemKind, type Chart } from '@ledgerlab/engine';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { formatDate, useMoney } from '../../lib/format';
import { useCompanyMutation, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

const KINDS: { kind: BankItemKind; label: string; sign: 1 | -1 }[] = [
  { kind: 'service_charge', label: 'Service charge', sign: -1 },
  { kind: 'nsf', label: 'NSF customer check', sign: -1 },
  { kind: 'interest', label: 'Interest earned', sign: 1 },
  { kind: 'collection', label: 'Note collected by the bank', sign: 1 },
];

function accountFor(chart: Chart, kind: BankItemKind): string | undefined {
  const find = (re: RegExp) => chart.accounts.find((a) => a.isActive && !a.isHeader && re.test(a.name))?.id;
  switch (kind) {
    case 'service_charge':
      return find(/Bank Service/i) ?? find(/Miscellaneous Expense/i);
    case 'nsf':
      return chart.byRole('ar_control')?.id;
    case 'interest':
      return find(/^Interest Revenue/i);
    case 'collection':
      return find(/^Notes Receivable/i);
    default:
      return undefined;
  }
}

export function BankingPage() {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const { data } = useLedgerData();
  const cashAccounts = data?.chart.ofSubtype('cash').filter((a) => a.isActive && !a.isHeader) ?? [];
  const [accountId, setAccountId] = useState('');
  const cashId = accountId || data?.chart.byRole('cash_default')?.id || cashAccounts[0]?.id || '';
  const lastDate = data?.entries.at(-1)?.date ?? '';
  const [date, setDate] = useState('');
  const asOf = date || lastDate;
  const [statement, setStatement] = useState(0);
  const [uncleared, setUncleared] = useState<Set<string>>(new Set());
  const [items, setItems] = useState<{ kind: BankItemKind; amount: number }[]>([]);

  const ledger = useMemo(() => (data && cashId && asOf ? accountLedger(data.chart, data.entries, cashId, { to: asOf }) : null), [data, cashId, asOf]);
  const post = useCompanyMutation((lines: { accountId: string; debit: number; credit: number }[]) => session.file.post({ date: asOf, entryType: 'standard', memo: 'Bank reconciliation adjustment', lines, source: 'bank' }));
  if (!data || !ledger) return <div className="page"><h1>Banking</h1><p className="muted">Post a cash transaction first.</p></div>;

  const rowKey = (r: (typeof ledger.rows)[number], i: number) => `${r.entryId ?? i}-${i}`;
  const rec = bankReconciliation({
    bankBalance: statement,
    bookBalance: ledger.closingBalance,
    depositsInTransit: ledger.rows.filter((r, i) => uncleared.has(rowKey(r, i)) && r.debit > 0).map((r) => r.debit),
    outstandingChecks: ledger.rows.filter((r, i) => uncleared.has(rowKey(r, i)) && r.credit > 0).map((r) => r.credit),
    bookItems: items.filter((i) => i.amount > 0).map((i) => {
      const k = KINDS.find((x) => x.kind === i.kind)!;
      return { kind: i.kind, amount: k.sign * i.amount, description: k.label };
    }),
  });

  const postItems = async () => {
    for (const it of items.filter((i) => i.amount > 0)) {
      const acct = accountFor(data.chart, it.kind);
      if (!acct) {
        toast(`Add an account for “${KINDS.find((k) => k.kind === it.kind)!.label}” to the chart first.`, 'error');
        return;
      }
      const sign = KINDS.find((k) => k.kind === it.kind)!.sign;
      const lines = sign > 0 ? [{ accountId: cashId, debit: it.amount, credit: 0 }, { accountId: acct, debit: 0, credit: it.amount }] : [{ accountId: acct, debit: it.amount, credit: 0 }, { accountId: cashId, debit: 0, credit: it.amount }];
      const r = await post.mutateAsync(lines);
      if (!r.ok) {
        toast(r.errors[0]?.message ?? 'Not posted', 'error');
        return;
      }
    }
    toast('Book-side entries posted. The Cash account now equals the adjusted balance.');
    setItems([]);
  };

  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>Banking</h1>
          <p className="muted">Bank reconciliation: untick the ledger lines that are not on the statement yet, enter what only the bank has recorded, and post the book-side entries.</p>
        </div>
      </div>
      <section className="card card-body form-grid">
        <label className="field"><span>Cash account</span>
          <select className="input" value={cashId} onChange={(e) => setAccountId(e.target.value)}>{cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}</select>
        </label>
        <label className="field"><span>Statement date</span><input className="input" type="date" value={asOf} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Balance per bank statement</span><MoneyInput value={statement} ariaLabel="Statement balance" onChange={setStatement} /></label>
        <div className="field"><span>Balance per books</span><strong className="num" style={{ textAlign: 'start', paddingTop: 6 }}>{fmt(ledger.closingBalance, { symbol: true })}</strong></div>
      </section>
      <div className="grid-2">
        <section className="card table-wrap">
          <table className="grid" aria-label="Cash ledger">
            <thead><tr><th>On statement</th><th>Date</th><th>Explanation</th><th className="num">Deposit</th><th className="num">Payment</th></tr></thead>
            <tbody>
              {ledger.rows.map((r, i) => {
                const k = rowKey(r, i);
                return (
                  <tr key={k}>
                    <td><input type="checkbox" aria-label={`Cleared: ${r.memo ?? r.entryNo}`} checked={!uncleared.has(k)} onChange={(e) => setUncleared((s) => { const n = new Set(s); if (e.target.checked) n.delete(k); else n.add(k); return n; })} /></td>
                    <td className="nowrap">{formatDate(r.date)}</td>
                    <td className="small">{r.memo}</td>
                    <td className="num">{r.debit ? fmt(r.debit) : ''}</td>
                    <td className="num">{r.credit ? fmt(r.credit) : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <section className="card card-body stack">
          <h2>Recorded by the bank only</h2>
          {items.map((it, i) => (
            <div className="row" key={i}>
              <select className="input" aria-label={`Bank item ${i + 1}`} value={it.kind} onChange={(e) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, kind: e.target.value as BankItemKind } : x)))}>
                {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
              </select>
              <span style={{ width: 140 }}><MoneyInput value={it.amount} ariaLabel={`Bank item ${i + 1} amount`} onChange={(m) => setItems((xs) => xs.map((x, j) => (j === i ? { ...x, amount: m } : x)))} /></span>
              <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove bank item ${i + 1}`} onClick={() => setItems((xs) => xs.filter((_, j) => j !== i))}><Icon name="trash" size={14} /></button>
            </div>
          ))}
          <div><button className="btn btn-sm" onClick={() => setItems((xs) => [...xs, { kind: 'service_charge', amount: 0 }])}><Icon name="plus" size={14} /> Add bank item</button></div>
          <div className="grid-2" style={{ gap: 12 }}>
            {[['Bank side', rec.bankSide, rec.adjustedBank, 'adj-bank'], ['Book side', rec.bookSide, rec.adjustedBook, 'adj-book']].map(([title, rows, total, id]) => (
              <table key={title as string} className="grid">
                <thead><tr><th colSpan={2}>{title as string}</th></tr></thead>
                <tbody>{(rows as { label: string; amount: number }[]).map((r, i) => <tr key={i}><td className="small">{r.label}</td><td className="num">{fmt(r.amount)}</td></tr>)}</tbody>
                <tfoot><tr><td>Adjusted balance</td><td className="num" data-testid={id as string}>{fmt(total as number)}</td></tr></tfoot>
              </table>
            ))}
          </div>
          {rec.balanced ? <span className="badge ok">✓ Reconciled: both adjusted balances agree</span> : <span className="badge void">Difference of {fmt(Math.abs(rec.difference))}: look for unrecorded items or errors</span>}
          <div><button className="btn btn-post" disabled={!rec.balanced || items.every((i) => i.amount === 0) || post.isPending} onClick={() => void postItems()}>Post book-side entries</button></div>
        </section>
      </div>
    </div>
  );
}
