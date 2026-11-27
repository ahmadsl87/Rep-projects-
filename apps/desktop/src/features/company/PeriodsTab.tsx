import { addDays, buildClosingEntries, trialBalance, type FiscalYear } from '@ledgerlab/engine';
import { useState } from 'react';
import { Dialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { formatDate, useAccountLabel, useMoney } from '../../lib/format';
import { useCompanyMutation, useLedgerData } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

export function PeriodsTab() {
  const session = useOpenSession();
  const toast = useToast();
  const { data } = useLedgerData();
  const [closing, setClosing] = useState<FiscalYear | null>(null);
  const run = useCompanyMutation((fn: () => Promise<unknown>) => fn());
  if (!data) return null;

  const act = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await run.mutateAsync(fn);
      toast(done);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };
  const lastYear = data.fiscalYears.at(-1);

  return (
    <div className="stack">
      <div className="page-header">
        <div className="titles">
          <h1>Periods & year-end</h1>
          <p className="muted">Close a month once its books are final. Closing the fiscal year zeroes the temporary accounts into Retained Earnings.</p>
        </div>
        <span className="spacer" />
        {lastYear && (
          <button className="btn" onClick={() => void act(() => session.file.addFiscalYear(addDays(lastYear.endDate, 1)), 'Next fiscal year added')}>
            <Icon name="plus" size={16} /> Add next fiscal year
          </button>
        )}
      </div>
      {data.fiscalYears.map((fy) => (
        <section key={fy.id} className="card">
          <div className="card-head">
            <h2>Fiscal year {fy.label}</h2>
            <span className="muted small">{formatDate(fy.startDate)} – {formatDate(fy.endDate)}</span>
            <span className={`badge ${fy.status}`}>{fy.status === 'open' ? 'Open' : 'Closed'}</span>
            <span className="spacer" />
            {fy.status === 'open' && <button className="btn btn-primary btn-sm" onClick={() => setClosing(fy)}>Close fiscal year…</button>}
          </div>
          <div className="table-wrap">
            <table className="grid">
              <thead><tr><th>Period</th><th>Dates</th><th>Status</th><th /></tr></thead>
              <tbody>
                {data.periods.filter((p) => p.fiscalYearId === fy.id).map((p) => (
                  <tr key={p.id}>
                    <td>{p.periodNo}</td>
                    <td>{formatDate(p.startDate)} – {formatDate(p.endDate)}</td>
                    <td><span className={`badge ${p.status}`}>{p.status[0]!.toUpperCase() + p.status.slice(1)}</span></td>
                    <td>
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        {p.status === 'open' && <button className="btn btn-sm" onClick={() => void act(() => session.file.closePeriod(p.id), `Period ${p.periodNo} closed`)}>Close</button>}
                        {p.status === 'closed' && fy.status === 'open' && <button className="btn btn-sm" onClick={() => void act(() => session.file.reopenPeriod(p.id), `Period ${p.periodNo} reopened`)}>Reopen</button>}
                        {p.status === 'closed' && (
                          <button className="btn btn-sm btn-ghost" title="Locking is permanent" onClick={() => void act(() => session.file.lockPeriod(p.id), `Period ${p.periodNo} locked`)}>
                            <Icon name="lock" size={14} /> Lock
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      <CloseYearDialog year={closing} onClose={() => setClosing(null)} />
    </div>
  );
}

function CloseYearDialog({ year, onClose }: { year: FiscalYear | null; onClose: () => void }) {
  const session = useOpenSession();
  const toast = useToast();
  const { data } = useLedgerData();
  const { fmt } = useMoney();
  const label = useAccountLabel();
  const close = useCompanyMutation(() => session.file.closeFiscalYear(year!.id));
  const [closedYear, setClosedYear] = useState<FiscalYear | null>(null);
  if (!data) return null;
  const preview = year && !closedYear ? buildClosingEntries(data.chart, data.entries, { date: year.endDate }) : null;
  const postClosing = closedYear ? trialBalance(data.chart, data.entries, { asOf: closedYear.endDate, kind: 'post_closing' }) : null;
  const finish = () => {
    setClosedYear(null);
    onClose();
  };

  const confirm = async () => {
    try {
      const posted = await close.mutateAsync(undefined);
      toast(`Fiscal year closed with ${posted.length} closing entr${posted.length === 1 ? 'y' : 'ies'}`);
      setClosedYear(year);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  return (
    <Dialog
      open={year !== null}
      wide
      title={`Close fiscal year ${year?.label ?? ''}`}
      onClose={finish}
      footer={
        closedYear ? (
          <button className="btn btn-primary" onClick={finish}>Done</button>
        ) : (
          <><button className="btn" onClick={finish}>Cancel</button><button className="btn btn-primary" onClick={() => void confirm()} disabled={close.isPending}>Post closing entries and close the year</button></>
        )
      }
    >
      {postClosing && (
        <div className="stack" aria-label="Post-closing trial balance">
          <ul className="issues"><li className="issue ok"><Icon name="check" size={16} /><span>The year is closed. Here is the post-closing trial balance: only permanent accounts remain.</span></li></ul>
          <table className="grid fixed">
            <thead><tr><th>Post-closing trial balance, {formatDate(closedYear!.endDate)}</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
            <tbody>
              {postClosing.rows.map((r) => (
                <tr key={r.account.id}><td>{label(r.account)}</td><td className="num">{fmt(r.debit, { blankZero: true })}</td><td className="num">{fmt(r.credit, { blankZero: true })}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><td>Totals</td><td className="num" data-testid="pctb-debit">{fmt(postClosing.totalDebit)}</td><td className="num">{fmt(postClosing.totalCredit)}</td></tr></tfoot>
          </table>
          {postClosing.temporaryAccountsWithBalance.length === 0 ? <span className="badge ok">✓ Every temporary account is zero</span> : <span className="badge void">Temporary accounts still have balances</span>}
        </div>
      )}
      {preview && (
        <>
          <p>
            These closing entries will be posted on <strong>{formatDate(year!.endDate)}</strong>. They move the year’s {preview.netIncome >= 0 ? 'net income' : 'net loss'} of{' '}
            <strong>{fmt(preview.netIncome, { symbol: true })}</strong> and dividends of <strong>{fmt(preview.dividends, { symbol: true })}</strong> into Retained Earnings. Every period in the year is then closed.
          </p>
          <p className="muted small">Back up first: a closed year cannot be reopened. Corrections then go into the next year as correcting entries.</p>
          {preview.entries.length === 0 && <p className="muted">There are no temporary account balances to close.</p>}
          {preview.entries.map((e, i) => (
            <table key={i} className="grid fixed" aria-label={e.memo}>
              <thead><tr><th>{i + 1}. {e.memo}</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
              <tbody>
                {e.lines.map((l, j) => {
                  const a = data.chart.get(l.accountId);
                  return (
                    <tr key={j}>
                      <td className={l.credit > 0 ? 'indent' : undefined}>{a ? label(a) : l.accountId}</td>
                      <td className="num">{fmt(l.debit, { blankZero: true })}</td>
                      <td className="num">{fmt(l.credit, { blankZero: true })}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ))}
        </>
      )}
    </Dialog>
  );
}
