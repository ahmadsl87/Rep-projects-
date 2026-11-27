/** Accounts receivable aging, from open invoices (used for the aging method of estimating bad debts). */
import { merchOf } from '@ledgerlab/db';
import { AGING_BUCKETS, agingBucket } from '@ledgerlab/engine';
import { useQuery } from '@tanstack/react-query';
import { formatDate, useMoney } from '../../lib/format';
import { useOpenSession } from '../../session/SessionContext';
import { StatementFrame } from './StatementView';

export function AgingReport({ company, asOf }: { company: string; asOf: string }) {
  const session = useOpenSession();
  const { fmt } = useMoney();
  const merch = merchOf(session.file);
  const { data } = useQuery({
    queryKey: ['company', session.id, 'aging', asOf],
    queryFn: async () => ({ open: (await merch.openDocuments('invoice')).filter((d) => d.open > 0 && d.date <= asOf), customers: await merch.contacts('customer') }),
  });
  if (!data) return null;
  const rows = data.customers
    .map((c) => {
      const buckets = AGING_BUCKETS.map(() => 0);
      for (const d of data.open.filter((x) => x.contactId === c.id)) buckets[agingBucket(d.dueDate ?? d.date, asOf)]! += d.open;
      return { name: c.name, buckets, total: buckets.reduce((s, b) => s + b, 0) };
    })
    .filter((r) => r.total > 0);
  const totals = AGING_BUCKETS.map((_, i) => rows.reduce((s, r) => s + (r.buckets[i] ?? 0), 0));
  return (
    <StatementFrame company={company} title="Accounts Receivable Aging" period={formatDate(asOf)}>
      {rows.length === 0 ? (
        <p className="muted">No open customer invoices. The aging uses invoices entered in Customers; receivables recorded only by journal entry have no due dates.</p>
      ) : (
        <div className="table-wrap">
          <table className="grid" aria-label="Aging">
            <thead><tr><th>Customer</th>{AGING_BUCKETS.map((b) => <th key={b} className="num">{b}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td>{r.buckets.map((b, i) => <td key={i} className="num">{fmt(b, { blankZero: true })}</td>)}<td className="num">{fmt(r.total)}</td></tr>)}</tbody>
            <tfoot><tr><td>Total</td>{totals.map((t, i) => <td key={i} className="num">{fmt(t)}</td>)}<td className="num" data-testid="aging-total">{fmt(totals.reduce((s, t) => s + t, 0))}</td></tr></tfoot>
          </table>
        </div>
      )}
      <p className="muted small check-line">Apply an estimated uncollectible percentage to each column; the total is the balance the Allowance for Doubtful Accounts should have (Journal → Adjusting entries → Bad debts).</p>
    </StatementFrame>
  );
}
