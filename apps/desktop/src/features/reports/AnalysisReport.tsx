/** Financial statement analysis (Module 14): ratios with formulas, and a common-size income statement. */
import { financialRatios, incomeStatement, vertical, type Ratio } from '@ledgerlab/engine';
import { formatDate, useMoney } from '../../lib/format';

type LedgerData = Awaited<ReturnType<import('@ledgerlab/db').CompanyFile['ledgerData']>>;
const GROUPS: [Ratio['group'], string][] = [['liquidity', 'Liquidity'], ['efficiency', 'Efficiency (activity)'], ['solvency', 'Solvency'], ['profitability', 'Profitability']];

export function AnalysisReport({ data, company, from, to }: { data: LedgerData; company: string; from: string; to: string }) {
  const { fmt } = useMoney();
  const ratios = financialRatios(data.chart, data.entries, { from, to });
  const show = (r: Ratio) => {
    if (r.value === null) return '—';
    if (r.unit === 'money') return fmt(r.value, { symbol: true });
    if (r.unit === 'percent') return `${r.value.toFixed(1)}%`;
    if (r.unit === 'days') return `${r.value.toFixed(1)} days`;
    if (r.unit === 'ratio') return `${r.value.toFixed(2)} : 1`;
    return `${r.value.toFixed(2)} times`;
  };
  const is = incomeStatement(data.chart, data.entries, { from, to });
  const base = is.netRevenue;
  const rows: [string, number][] = [['Net sales / revenue', is.netRevenue], ...(is.grossProfit !== null ? ([['Cost of goods sold', is.costOfGoodsSold], ['Gross profit', is.grossProfit]] as [string, number][]) : []), ['Operating expenses', is.operatingExpenses], ['Operating income', is.operatingIncome], ['Other income and expense, net', is.otherNet], ['Income tax expense', is.incomeTaxExpense], ['Net income', is.netIncome]];
  return (
    <div className="stack">
      <section className="card card-body">
        <h2>{company}: ratio analysis</h2>
        <p className="muted small">For {formatDate(from)} to {formatDate(to)}. Averages use the balances at the start and end of the period; ratios marked * use the ending balance only, because the company had no balances at the start. Compare ratios with the same company over time and with similar companies, not with a fixed rule.</p>
        <div className="grid-2">
          {GROUPS.map(([g, title]) => (
            <table key={g} className="grid" aria-label={`${title} ratios`}>
              <thead><tr><th colSpan={2}>{title}</th></tr></thead>
              <tbody>
                {ratios.filter((r) => r.group === g).map((r) => (
                  <tr key={r.id} title={r.meaning}>
                    <td><div>{r.label}{r.endingOnly ? ' *' : ''}</div><div className="muted small">{r.formula}</div></td>
                    <td className="num nowrap" data-testid={`ratio-${r.id}`}>{show(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
        </div>
      </section>
      <section className="card card-body">
        <h2>Common-size income statement</h2>
        <table className="grid fixed" style={{ maxWidth: 620 }} aria-label="Common-size income statement">
          <thead><tr><th /><th className="num">Amount</th><th className="num">% of net sales</th></tr></thead>
          <tbody>{rows.map(([l, v]) => <tr key={l}><td>{l}</td><td className="num">{fmt(v)}</td><td className="num">{vertical(v, base)?.toFixed(1) ?? '—'}%</td></tr>)}</tbody>
        </table>
      </section>
    </div>
  );
}
