import { CHART_TEMPLATES } from '@ledgerlab/content';
import { accountBalance, accountTotals, balanceSheet, incomeStatement } from '@ledgerlab/engine';
import type { ViewId } from '../../app/nav';
import { Icon } from '../../components/Icon';
import { formatDate, useMoney } from '../../lib/format';
import { useCompanyInfo, useDrafts, useLedgerData } from '../../session/queries';

export function OverviewTab({ onNavigate, onBackup }: { onNavigate: (v: ViewId) => void; onBackup: () => void }) {
  const { data } = useLedgerData();
  const { data: info } = useCompanyInfo();
  const { data: drafts = [] } = useDrafts();
  const { fmt } = useMoney();
  if (!data || !info) return null;
  const { chart, entries, fiscalYears } = data;

  const lastDate = entries.at(-1)?.date ?? fiscalYears[0]?.startDate ?? '';
  const fy = fiscalYears.find((y) => lastDate >= y.startDate && lastDate <= y.endDate) ?? fiscalYears[0];
  const bs = balanceSheet(chart, entries, { asOf: lastDate });
  const ni = fy ? incomeStatement(chart, entries, { from: fy.startDate, to: lastDate }).netIncome : 0;
  const totals = accountTotals(entries);
  const cash = chart.ofSubtype('cash').reduce((s, a) => s + accountBalance(a, totals), 0);
  const posted = entries.length;

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-header">
        <div className="titles">
          <h1>{info.name}</h1>
          <p className="muted">
            {CHART_TEMPLATES[info.chartTemplate as keyof typeof CHART_TEMPLATES]?.name ?? 'Custom chart'} · {info.currency} · fiscal year {fy ? `${formatDate(fy.startDate)} – ${formatDate(fy.endDate)}` : ''}
          </p>
        </div>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => onNavigate('journal')}><Icon name="plus" size={16} /> New journal entry</button>
        <button className="btn" onClick={() => onNavigate('reports')}><Icon name="reports" size={16} /> Reports</button>
      </div>

      <section className="card card-body stack" aria-label="Accounting equation">
        <div className="row">
          <h2>The accounting equation</h2>
          <span className="spacer" />
          <span className="muted small">as of {lastDate ? formatDate(lastDate) : '—'}</span>
        </div>
        <div className="equation">
          <div className="card stat"><div className="label">Assets</div><div className="value" data-testid="eq-assets">{fmt(bs.totalAssets, { symbol: true })}</div><div className="hint">What the company owns</div></div>
          <div className="eq-op">=</div>
          <div className="card stat"><div className="label">Liabilities</div><div className="value">{fmt(bs.totalLiabilities, { symbol: true })}</div><div className="hint">What it owes to creditors</div></div>
          <div className="eq-op">+</div>
          <div className="card stat"><div className="label">Stockholders’ equity</div><div className="value">{fmt(bs.totalEquity, { symbol: true })}</div><div className="hint">The owners’ claim, including earnings to date</div></div>
        </div>
        <p className="small">{bs.isBalanced ? <span className="badge ok">✓ In balance</span> : <span className="badge void">✗ Out of balance</span>} <span className="muted">Every posted entry keeps both sides equal. Watch these change as you post.</span></p>
      </section>

      <div className="grid-4">
        <div className="card stat"><div className="label">Cash</div><div className="value">{fmt(cash, { symbol: true })}</div></div>
        <div className="card stat"><div className="label">{ni >= 0 ? 'Net income' : 'Net loss'}, year to date</div><div className="value">{fmt(ni, { symbol: true })}</div></div>
        <div className="card stat"><div className="label">Posted entries</div><div className="value">{posted}</div></div>
        <div className="card stat">
          <div className="label">Drafts waiting</div><div className="value">{drafts.length}</div>
          {drafts.length > 0 && <div className="hint"><button className="btn btn-sm" onClick={() => onNavigate('journal')}>Review drafts</button></div>}
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Recent entries</h2><span className="spacer" /><button className="btn btn-sm btn-ghost" onClick={() => onNavigate('journal')}>Open journal</button></div>
          {entries.length === 0 ? (
            <div className="empty"><p>No entries yet. Start with the owners’ investment, e.g. issuing common stock for cash.</p></div>
          ) : (
            <table className="grid">
              <tbody>
                {entries.slice(-6).reverse().map((e) => (
                  <tr key={e.id}>
                    <td className="faint" style={{ width: 44 }}>#{e.entryNo}</td>
                    <td className="nowrap">{formatDate(e.date)}</td>
                    <td>{e.memo ?? ''} {e.status === 'void' && <span className="badge void">Void</span>}</td>
                    <td className="num">{fmt(e.lines.reduce((s, l) => s + l.debit, 0))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="card card-body stack">
          <h2>Keep your work safe</h2>
          <p className="muted">A backup is a complete copy of the company file. Back up before closing a year or trying something risky.</p>
          <div><button className="btn" onClick={onBackup}><Icon name="download" size={16} /> Back up now</button></div>
          <h3 style={{ marginTop: 8 }}>The accounting cycle in LedgerLab</h3>
          <ol className="muted small" style={{ margin: 0, paddingInlineStart: 18, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <li>Journalize transactions (Journal → New entry)</li>
            <li>Post: happens automatically; see Ledger</li>
            <li>Prepare an unadjusted trial balance (Reports)</li>
            <li>Record adjusting entries (entry type “Adjusting”)</li>
            <li>Prepare the adjusted trial balance and statements</li>
            <li>Close the year (Company → Periods & year-end)</li>
            <li>Prepare the post-closing trial balance</li>
          </ol>
        </section>
      </div>
    </div>
  );
}
