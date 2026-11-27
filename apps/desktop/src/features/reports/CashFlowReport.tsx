/** Statement of cash flows (Module 13): indirect or direct method, built from the journal. */
import { cashFlowStatement } from '@ledgerlab/engine';
import { useState } from 'react';
import { formatDate, useMoney } from '../../lib/format';
import { Row, StatementFrame } from './StatementView';

type LedgerData = Awaited<ReturnType<import('@ledgerlab/db').CompanyFile['ledgerData']>>;

export function CashFlowReport({ data, company, from, to }: { data: LedgerData; company: string; from: string; to: string }) {
  const { fmt } = useMoney();
  const [method, setMethod] = useState<'indirect' | 'direct'>('indirect');
  const cf = cashFlowStatement(data.chart, data.entries, { from, to });
  const ok = cf.beginningCash + cf.netChange === cf.endingCash;
  return (
    <>
      <div className="segmented no-print" role="group" aria-label="Cash flow method">
        <button aria-pressed={method === 'indirect'} onClick={() => setMethod('indirect')}>Indirect method</button>
        <button aria-pressed={method === 'direct'} onClick={() => setMethod('direct')}>Direct method</button>
      </div>
      <StatementFrame company={company} title="Statement of Cash Flows" period={`For the period ${formatDate(from)} to ${formatDate(to)}`}>
        <Row label="Cash flows from operating activities" kind="section" />
        {method === 'indirect' && cf.operating.indirect.length > 1 && <Row label="Adjustments to reconcile net income to net cash from operating activities:" indent={1} />}
        {(method === 'indirect' ? cf.operating.indirect : cf.operating.direct).map((l, i) => <Row key={l.label} label={l.label} indent={method === 'indirect' && i > 0 ? 2 : 1} inner={l.amount} />)}
        <Row label={`Net cash ${cf.operating.total >= 0 ? 'provided by' : 'used in'} operating activities`} kind="subtotal" outer={cf.operating.total} testId="cf-operating" />
        <Row label="Cash flows from investing activities" kind="section" />
        {cf.investing.lines.map((l) => <Row key={l.label} label={l.label} indent={1} inner={l.amount} />)}
        <Row label={`Net cash ${cf.investing.total >= 0 ? 'provided by' : 'used in'} investing activities`} kind="subtotal" outer={cf.investing.total} testId="cf-investing" />
        <Row label="Cash flows from financing activities" kind="section" />
        {cf.financing.lines.map((l) => <Row key={l.label} label={l.label} indent={1} inner={l.amount} />)}
        <Row label={`Net cash ${cf.financing.total >= 0 ? 'provided by' : 'used in'} financing activities`} kind="subtotal" outer={cf.financing.total} testId="cf-financing" />
        <Row label={`Net ${cf.netChange >= 0 ? 'increase' : 'decrease'} in cash`} kind="total" outer={cf.netChange} testId="cf-net" />
        <Row label={`Cash, ${formatDate(from)}`} outer={cf.beginningCash} />
        <Row label={`Cash, ${formatDate(to)}`} kind="grand" outer={cf.endingCash} testId="cf-ending" />
        {cf.noncash.length > 0 && (
          <>
            <Row label="Noncash investing and financing activities" kind="section" />
            {cf.noncash.map((l, i) => <Row key={i} label={l.label} indent={1} outer={l.amount} />)}
          </>
        )}
        {method === 'direct' && <p className="muted small check-line">Companies using the direct method must also show the reconciliation of net income to operating cash (the indirect method) in a separate schedule.</p>}
        <p className={`small check-line ${ok ? 'muted' : ''}`}>{ok ? `✓ Beginning cash ${fmt(cf.beginningCash)} + net change ${fmt(cf.netChange)} = ending cash ${fmt(cf.endingCash)}, the Cash balance on the balance sheet.` : 'The net change does not agree with the cash accounts: check for entries outside the period.'}</p>
        {cf.otherNoncash !== 0 && <p className="muted small">“Other noncash items” is the part of net income that neither used nor provided cash and is not shown above (for example, amortization of a bond discount). LedgerLab computes it so the two methods agree.</p>}
      </StatementFrame>
    </>
  );
}
