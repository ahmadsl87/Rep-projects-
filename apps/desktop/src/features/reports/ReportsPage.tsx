/** Trial balances and the financial statements, computed live from the journal. */
import {
  balanceSheet,
  endOfMonth,
  incomeStatement,
  retainedEarningsStatement,
  trialBalance,
  worksheet,
  type IncomeStatementFormat,
  type TrialBalanceKind,
} from '@ledgerlab/engine';
import { useMemo, useRef, useState } from 'react';
import { useToast } from '../../components/Toast';
import { toPdf } from '../../lib/export/pdf';
import { tableFromElement, toCsv } from '../../lib/export/table';
import { toXlsx } from '../../lib/export/xlsx';
import { useSession } from '../../session/SessionContext';
import { Icon } from '../../components/Icon';
import { formatDate, useMoney } from '../../lib/format';
import { useCompanyInfo, useLedgerData } from '../../session/queries';
import { AgingReport } from './AgingReport';
import { SchedulesReport } from './SchedulesReport';
import { CashFlowReport } from './CashFlowReport';
import { AnalysisReport } from './AnalysisReport';

type LedgerData = Awaited<ReturnType<import('@ledgerlab/db').CompanyFile['ledgerData']>>;
import { Row, SectionRows, StatementFrame } from './StatementView';

type Report = 'tb' | 'ws' | 'is' | 're' | 'bs' | 'cf' | 'an' | 'ar' | 'sched';
const REPORTS: [Report, string][] = [
  ['tb', 'Trial balance'],
  ['ws', 'Worksheet'],
  ['is', 'Income statement'],
  ['re', 'Retained earnings'],
  ['bs', 'Balance sheet'],
  ['cf', 'Cash flows'],
  ['an', 'Analysis'],
  ['ar', 'A/R aging'],
  ['sched', 'Schedules'],
];

export function ReportsPage() {
  const { data } = useLedgerData();
  const { data: info } = useCompanyInfo();
  const [report, setReport] = useState<Report>('tb');

  // Default range: the fiscal year of the latest entry, through the end of that entry's month.
  const defaults = useMemo(() => {
    if (!data) return { from: '', to: '' };
    const last = data.entries.filter((e) => e.entryType !== 'closing').at(-1)?.date ?? data.periods.find((p) => p.status === 'open')?.startDate ?? data.fiscalYears[0]?.startDate ?? '';
    const fy = data.fiscalYears.find((y) => last >= y.startDate && last <= y.endDate) ?? data.fiscalYears[0];
    return { from: fy?.startDate ?? last, to: last ? endOfMonth(last) : '' };
  }, [data]);
  const [fromState, setFrom] = useState<string | null>(null);
  const [toState, setTo] = useState<string | null>(null);
  const from = fromState ?? defaults.from;
  const to = toState ?? defaults.to;
  const [tbKind, setTbKind] = useState<TrialBalanceKind>('adjusted');
  const [isFormat, setIsFormat] = useState<IncomeStatementFormat>('multi_step');
  const output = useRef<HTMLDivElement>(null);
  const { platform } = useSession();
  const toast = useToast();

  if (!data || !info) return null;
  const usesRange = report === 'is' || report === 're' || report === 'ws' || report === 'cf' || report === 'an';

  return (
    <div className="page">
      <div className="page-header no-print">
        <div className="titles">
          <h1>Reports</h1>
          <p className="muted">Built directly from posted entries. Post or void an entry and these update immediately.</p>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => window.print()}><Icon name="print" size={16} /> Print</button>
        <ExportMenu
          disabled={report === 'sched'}
          onExport={async (kind) => {
            const el = output.current;
            if (!el) return;
            const table = tableFromElement(el);
            const title = REPORTS.find(([id]) => id === report)?.[1] ?? 'Report';
            if (!table.heading.length) table.heading.push(info.name, title, to ? `As of ${formatDate(to)}` : '');
            const base = `${info.name} ${title} ${to}`.replace(/[^\p{L}\p{N} _.-]+/gu, '').trim();
            const data = kind === 'xlsx' ? toXlsx(table, title, info.minorUnits) : kind === 'pdf' ? toPdf(table) : new TextEncoder().encode(`\ufeff${toCsv(table)}`);
            try {
              const where = await platform.saveFile({ defaultName: `${base}.${kind}`, filterName: kind === 'xlsx' ? 'Excel workbook' : kind === 'pdf' ? 'PDF document' : 'CSV file', extension: kind, data });
              if (where) toast(`Exported ${title} to ${where}`);
            } catch (e) {
              toast(e instanceof Error ? e.message : String(e), 'error');
            }
          }}
        />
      </div>
      <div className="tabs no-print" role="tablist">
        {REPORTS.map(([id, label]) => (
          <button key={id} className="tab" role="tab" aria-selected={report === id} onClick={() => setReport(id)}>{label}</button>
        ))}
      </div>
      {report !== 'sched' && <div className="row wrap no-print">
        {usesRange && <label className="field"><span>From</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>}
        <label className="field"><span>{usesRange ? 'To' : 'As of'}</span><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {report === 'tb' && (
          <div className="field"><span>Kind</span>
            <div className="segmented" role="group" aria-label="Trial balance kind">
              {(['unadjusted', 'adjusted', 'post_closing'] as const).map((k) => (
                <button key={k} aria-pressed={tbKind === k} onClick={() => setTbKind(k)}>{k === 'post_closing' ? 'Post-closing' : k[0]!.toUpperCase() + k.slice(1)}</button>
              ))}
            </div>
          </div>
        )}
        {report === 'is' && (
          <div className="field"><span>Format</span>
            <div className="segmented" role="group" aria-label="Income statement format">
              <button aria-pressed={isFormat === 'multi_step'} onClick={() => setIsFormat('multi_step')}>Multi-step</button>
              <button aria-pressed={isFormat === 'single_step'} onClick={() => setIsFormat('single_step')}>Single-step</button>
            </div>
          </div>
        )}
      </div>}

      {report === 'sched' && <SchedulesReport />}
      <div ref={output}>
      {to && report === 'tb' && <TrialBalanceReport data={data} company={info.name} asOf={to} kind={tbKind} periodStart={from} />}
      {to && from && report === 'ws' && <WorksheetReport data={data} company={info.name} from={from} to={to} />}
      {to && from && report === 'is' && <IncomeStatementReport data={data} company={info.name} from={from} to={to} format={isFormat} />}
      {to && from && report === 're' && <RetainedEarningsReport data={data} company={info.name} from={from} to={to} />}
      {to && from && report === 'cf' && <CashFlowReport data={data} company={info.name} from={from} to={to} />}
      {to && from && report === 'an' && <AnalysisReport data={data} company={info.name} from={from} to={to} />}
      {to && report === 'ar' && <AgingReport company={info.name} asOf={to} />}
      {to && report === 'bs' && <BalanceSheetReport data={data} company={info.name} asOf={to} />}
      </div>
    </div>
  );
}

function ExportMenu({ onExport, disabled }: { onExport: (kind: 'xlsx' | 'pdf' | 'csv') => void; disabled?: boolean }) {
  return (
    <div className="segmented" role="group" aria-label="Export">
      {(['xlsx', 'pdf', 'csv'] as const).map((k) => (
        <button key={k} disabled={disabled} onClick={() => onExport(k)} title={`Export the report as ${k.toUpperCase()}`}>{k === 'xlsx' ? 'Excel' : k.toUpperCase()}</button>
      ))}
    </div>
  );
}

function TrialBalanceReport({ data, company, asOf, kind, periodStart }: { data: LedgerData; company: string; asOf: string; kind: TrialBalanceKind; periodStart: string }) {
  const { fmt } = useMoney();
  const tb = trialBalance(data.chart, data.entries, { asOf, kind, periodStart });
  const title = { unadjusted: 'Unadjusted Trial Balance', adjusted: 'Adjusted Trial Balance', post_closing: 'Post-Closing Trial Balance' }[kind];
  return (
    <StatementFrame company={company} title={title} period={formatDate(asOf)}>
      <table className="grid" aria-label={title}>
        <thead><tr><th style={{ width: 70 }}>No.</th><th>Account</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
        <tbody>
          {tb.rows.map((r) => (
            <tr key={r.account.id}><td className="faint">{r.account.code}</td><td>{r.account.name}</td><td className="num">{fmt(r.debit, { blankZero: true })}</td><td className="num">{fmt(r.credit, { blankZero: true })}</td></tr>
          ))}
        </tbody>
        <tfoot>
          <tr><td /><td>Totals</td><td className="num" data-testid="tb-debit">{fmt(tb.totalDebit, { symbol: true })}</td><td className="num" data-testid="tb-credit">{fmt(tb.totalCredit, { symbol: true })}</td></tr>
        </tfoot>
      </table>
      <div className="check-line row wrap">
        {tb.isBalanced ? <span className="badge ok">✓ Debits equal credits</span> : <span className="badge void">✗ Out of balance</span>}
        {kind === 'post_closing' && tb.temporaryAccountsWithBalance.length > 0 && (
          <span className="small" style={{ color: 'var(--warning)' }}>
            Temporary accounts still have balances ({tb.temporaryAccountsWithBalance.map((a) => a.name).join(', ')}). They are zeroed by the year-end close (Company → Periods).
          </span>
        )}
        {kind !== 'post_closing' && <span className="muted small">A balanced trial balance proves debits equal credits. It does not prove every entry used the right accounts.</span>}
      </div>
    </StatementFrame>
  );
}

function IncomeStatementReport({ data, company, from: f, to: t, format }: { data: LedgerData; company: string; from: string; to: string; format: IncomeStatementFormat }) {
  const is = incomeStatement(data.chart, data.entries, { from: f, to: t, format });
  const ni = is.netIncome;
  return (
    <StatementFrame company={company} title="Income Statement" period={`For the period ${formatDate(f)} to ${formatDate(t)}`}>
      {format === 'multi_step' ? (
        <>
          {is.sections.filter((s) => s.key === 'revenue').map((s) => <SectionRows key={s.key} section={s} totalLabel="Net revenue" />)}
          {is.grossProfit !== null && (
            <>
              {is.sections.filter((s) => s.key === 'cogs').map((s) => <SectionRows key={s.key} section={s} totalLabel="Total cost of goods sold" />)}
              <Row label="Gross profit" kind="subtotal" outer={is.grossProfit} />
            </>
          )}
          {is.sections.filter((s) => s.key === 'operating_expenses').map((s) => <SectionRows key={s.key} section={s} />)}
          <Row label={is.operatingIncome >= 0 ? 'Operating income' : 'Operating loss'} kind="subtotal" outer={is.operatingIncome} />
          {is.sections.filter((s) => s.key === 'other').map((s) => <SectionRows key={s.key} section={s} totalLabel="Net other income (expense)" />)}
          {is.incomeTaxExpense !== 0 && (
            <>
              <Row label="Income before income taxes" kind="subtotal" outer={is.incomeBeforeTax} />
              <Row label="Income tax expense" outer={-is.incomeTaxExpense} />
            </>
          )}
        </>
      ) : (
        is.sections.map((s) => <SectionRows key={s.key} section={s} />)
      )}
      <Row label={ni >= 0 ? 'Net income' : 'Net loss'} kind="total" outer={ni} testId="net-income" />
    </StatementFrame>
  );
}

function RetainedEarningsReport({ data, company, from: f, to: t }: { data: LedgerData; company: string; from: string; to: string }) {
  const re = retainedEarningsStatement(data.chart, data.entries, { from: f, to: t });
  return (
    <StatementFrame company={company} title="Statement of Retained Earnings" period={`For the period ${formatDate(f)} to ${formatDate(t)}`}>
      <Row label={`Retained earnings, ${formatDate(f)}`} outer={re.beginning} />
      {re.directAdjustments !== 0 && (
        <>
          <Row label="Prior-period adjustments and other direct changes" indent={1} outer={re.directAdjustments} />
          <Row label="Adjusted beginning balance" kind="subtotal" outer={re.adjustedBeginning} />
        </>
      )}
      <Row label={re.netIncome >= 0 ? 'Add: Net income' : 'Less: Net loss'} indent={1} outer={re.netIncome} />
      <Row label="Less: Dividends" indent={1} outer={-re.dividends} />
      <Row label={`Retained earnings, ${formatDate(t)}`} kind="total" outer={re.ending} testId="re-ending" />
      <p className="muted small check-line">Net income comes from the income statement for the same period; the ending balance appears on the balance sheet.</p>
    </StatementFrame>
  );
}

function BalanceSheetReport({ data, company, asOf }: { data: LedgerData; company: string; asOf: string }) {
  const bs = balanceSheet(data.chart, data.entries, { asOf });
  return (
    <StatementFrame company={company} title="Balance Sheet" period={formatDate(asOf)}>
      <Row label="Assets" kind="section" />
      <SectionRows section={bs.currentAssets} />
      <SectionRows section={bs.nonCurrentAssets} />
      <Row label="Total assets" kind="grand" outer={bs.totalAssets} testId="total-assets" />
      <Row label="Liabilities and stockholders’ equity" kind="section" />
      <SectionRows section={bs.currentLiabilities} />
      <SectionRows section={bs.longTermLiabilities} />
      <Row label="Total liabilities" kind="subtotal" outer={bs.totalLiabilities} />
      <SectionRows section={bs.equity} totalLabel="Total stockholders’ equity" />
      <Row label="Total liabilities and stockholders’ equity" kind="grand" outer={bs.totalLiabilitiesAndEquity} testId="total-le" />
      <div className="check-line">
        {bs.isBalanced ? <span className="badge ok">✓ Assets = Liabilities + Stockholders’ equity</span> : <span className="badge void">✗ Does not balance</span>}
      </div>
    </StatementFrame>
  );
}

function WorksheetReport({ data, company, from, to }: { data: LedgerData; company: string; from: string; to: string }) {
  const { fmt } = useMoney();
  const ws = worksheet(data.chart, data.entries, { asOf: to, periodStart: from });
  const cols = ['trialBalance', 'adjustments', 'adjusted', 'incomeStatement', 'balanceSheet'] as const;
  const heads = ['Trial balance', 'Adjustments', 'Adjusted trial balance', 'Income statement', 'Balance sheet'];
  const cell = (n: number) => (n ? fmt(n) : '');
  const niDebitSide = ws.netIncome >= 0;
  return (
    <div className="card worksheet" aria-label="Worksheet">
      <div className="statement-head" style={{ padding: '16px 16px 0' }}>
        <div className="co">{company}</div>
        <div className="title">Worksheet</div>
        <div className="period">For the period {formatDate(from)} to {formatDate(to)}</div>
      </div>
      <div className="table-wrap">
        <table className="grid ws-table">
          <thead>
            <tr><th rowSpan={2}>Account</th>{heads.map((h) => <th key={h} colSpan={2} className="ws-group">{h}</th>)}</tr>
            <tr>{cols.flatMap((c) => [<th key={`${c}d`} className="num">Dr</th>, <th key={`${c}c`} className="num">Cr</th>])}</tr>
          </thead>
          <tbody>
            {ws.rows.map((r) => (
              <tr key={r.account.id}>
                <td className="nowrap">{r.account.code} {r.account.name}</td>
                {cols.flatMap((c) => [<td key={`${c}d`} className="num">{cell(r[c].debit)}</td>, <td key={`${c}c`} className="num">{cell(r[c].credit)}</td>])}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>Totals</td>
              {cols.flatMap((c) => [<td key={`${c}d`} className="num">{fmt(ws.totals[c].debit)}</td>, <td key={`${c}c`} className="num">{fmt(ws.totals[c].credit)}</td>])}
            </tr>
            <tr>
              <td>{niDebitSide ? 'Net income' : 'Net loss'}</td>
              <td colSpan={6} />
              <td className="num">{niDebitSide ? fmt(ws.netIncome) : ''}</td>
              <td className="num">{niDebitSide ? '' : fmt(-ws.netIncome)}</td>
              <td className="num">{niDebitSide ? '' : fmt(-ws.netIncome)}</td>
              <td className="num" data-testid="ws-ni">{niDebitSide ? fmt(ws.netIncome) : ''}</td>
            </tr>
            <tr>
              <td>Totals</td>
              <td colSpan={6} />
              <td className="num">{fmt(ws.finalTotals.incomeStatement.debit)}</td>
              <td className="num">{fmt(ws.finalTotals.incomeStatement.credit)}</td>
              <td className="num">{fmt(ws.finalTotals.balanceSheet.debit)}</td>
              <td className="num">{fmt(ws.finalTotals.balanceSheet.credit)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="card-body">
        {ws.balanced ? <span className="badge ok">✓ Every pair of columns balances</span> : <span className="badge void">✗ The columns do not balance</span>}{' '}
        <span className="muted small">Adjustments are the entries of type Adjusting dated from {formatDate(from)}.</span>
      </div>
    </div>
  );
}
