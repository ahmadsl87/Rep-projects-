/** General ledger: account list with balances; ledger card with running balance or a T-account view. */
import { accountBalance, accountLedger, accountTotals, tAccount, type Account, type Chart, type PostedEntry } from '@ledgerlab/engine';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { ENTRY_TYPE_LABEL, formatDate, TYPE_LABEL, useMoney } from '../../lib/format';
import { useLedgerData } from '../../session/queries';

const TYPES: Account['type'][] = ['asset', 'liability', 'equity', 'revenue', 'expense'];

export function LedgerPage() {
  const { data } = useLedgerData();
  const { fmt } = useMoney();
  const [selected, setSelected] = useState<string>('');
  const [view, setView] = useState<'ledger' | 'taccount'>('ledger');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [filter, setFilter] = useState<'all' | Account['type']>('all');
  const [hideZero, setHideZero] = useState(true);

  const totals = useMemo(() => (data ? accountTotals(data.entries, to ? { to } : {}) : new Map()), [data, to]);
  if (!data) return null;
  const { chart, entries } = data;
  const accountId = selected || chart.byRole('cash_default')?.id || chart.accounts[0]?.id || '';
  const range = { ...(from && { from }), ...(to && { to }) };

  const list = chart.accounts.filter((a) => !a.isHeader && (filter === 'all' || a.type === filter) && (!hideZero || accountBalance(a, totals) !== 0 || a.id === accountId));

  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>Ledger</h1>
          <p className="muted">Every posted journal line, collected by account. Balances are shown on each account’s normal side.</p>
        </div>
        <span className="spacer" />
        <label className="field"><span>From</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>To</span><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 330px) 1fr', gap: 16, alignItems: 'start' }}>
        <div className="card">
          <div className="card-head row wrap">
            <select className="input" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Account type">
              <option value="all">All accounts</option>
              {TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
            </select>
            <label className="check small"><input type="checkbox" checked={hideZero} onChange={(e) => setHideZero(e.target.checked)} /> Hide zero</label>
          </div>
          <div className="table-wrap" style={{ maxHeight: 560, overflowY: 'auto' }}>
            <table className="grid" aria-label="Accounts">
              <thead><tr><th>Account</th><th className="num">Balance</th></tr></thead>
              <tbody>
                {list.map((a) => (
                  <tr key={a.id} className={`clickable${a.id === accountId ? ' selected' : ''}`} onClick={() => setSelected(a.id)}>
                    <td><span className="faint small">{a.code}</span> {a.name}</td>
                    <td className="num">{fmt(accountBalance(a, totals))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          {accountId ? (
            view === 'ledger' ? (
              <LedgerCard chart={chart} entries={entries} accountId={accountId} range={range} onView={setView} />
            ) : (
              <TAccountCard chart={chart} entries={entries} accountId={accountId} range={range} onView={setView} />
            )
          ) : (
            <div className="empty">Choose an account.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function Header({ account, onView, current }: { account: Account; onView: (v: 'ledger' | 'taccount') => void; current: 'ledger' | 'taccount' }) {
  return (
    <div className="card-head row wrap">
      <div>
        <h2>{account.code} {account.name}</h2>
        <span className="muted small">
          {account.isContra ? 'Contra ' : ''}{TYPE_LABEL[account.type].toLowerCase()} · normal {account.normalBalance} balance
          {account.isTemporary ? ' · temporary (closed at year end)' : ''}
        </span>
      </div>
      <span className="spacer" />
      <div className="segmented" role="group" aria-label="Ledger view">
        <button aria-pressed={current === 'ledger'} onClick={() => onView('ledger')}>Ledger</button>
        <button aria-pressed={current === 'taccount'} onClick={() => onView('taccount')}>T-account</button>
      </div>
    </div>
  );
}

function LedgerCard({ chart, entries, accountId: id, range: r, onView }: { chart: Chart; entries: PostedEntry[]; accountId: string; range: { from?: string; to?: string }; onView: (v: 'ledger' | 'taccount') => void }) {
  const { fmt } = useMoney();
  const l = accountLedger(chart, entries, id, r);
  return (
    <>
      <Header account={l.account} onView={onView} current="ledger" />
      <div className="table-wrap">
        <table className="grid" aria-label={`Ledger for ${l.account.name}`}>
          <thead><tr><th>Date</th><th>No.</th><th>Explanation</th><th className="num">Debit</th><th className="num">Credit</th><th className="num">Balance</th></tr></thead>
          <tbody>
            {r.from && (
              <tr><td>{formatDate(r.from)}</td><td /><td><em>Opening balance</em></td><td /><td /><td className="num">{fmt(l.openingBalance)}</td></tr>
            )}
            {l.rows.length === 0 && <tr><td colSpan={6} className="muted">No postings{r.from || r.to ? ' in this range' : ''}.</td></tr>}
            {l.rows.map((row, i) => (
              <tr key={i}>
                <td className="nowrap">{formatDate(row.date)}</td>
                <td>{row.entryNo}</td>
                <td>{row.entryType !== 'standard' && <span className={`badge ${row.entryType}`}>{ENTRY_TYPE_LABEL[row.entryType]}</span>} {row.memo}</td>
                <td className="num">{fmt(row.debit, { blankZero: true })}</td>
                <td className="num">{fmt(row.credit, { blankZero: true })}</td>
                <td className="num">{fmt(row.balance)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={3}>Totals and ending balance</td><td className="num">{fmt(l.totalDebits)}</td><td className="num">{fmt(l.totalCredits)}</td><td className="num" data-testid="ledger-balance">{fmt(l.closingBalance)}</td></tr>
          </tfoot>
        </table>
      </div>
      {l.closingBalance < 0 && (
        <p className="card-body small" style={{ color: 'var(--warning)' }}>
          <Icon name="info" size={14} /> This account has an <strong>abnormal balance</strong>: it sits on the opposite side from its normal {l.account.normalBalance} balance. Check for a posting error.
        </p>
      )}
    </>
  );
}

function TAccountCard({ chart, entries, accountId: id, range: r, onView }: { chart: Chart; entries: PostedEntry[]; accountId: string; range: { from?: string; to?: string }; onView: (v: 'ledger' | 'taccount') => void }) {
  const { fmt } = useMoney();
  const t = tAccount(chart, entries, id, r);
  const side = (items: typeof t.debits) =>
    items.map((it, i) => (
      <div className="t-row" key={i}>
        <span className="ref">{it.isOpening ? 'Bal.' : `#${it.entryNo} · ${it.date.slice(5)}`}</span>
        <span className="num">{fmt(it.amount)}</span>
      </div>
    ));
  return (
    <>
      <Header account={t.account} onView={onView} current="taccount" />
      <div className="card-body">
        <div className="taccount" aria-label={`T-account for ${t.account.name}`}>
          <div className="t-title">{t.account.name}</div>
          <div className="t-body">
            <div className="t-side">
              <div className="faint small">Debit</div>
              {side(t.debits)}
              <div className="t-fill" />
              <div className="t-row t-total"><span>Total</span><span className="num">{fmt(t.totalDebits)}</span></div>
              <div className="t-row t-balance" style={{ visibility: t.endingSide === 'debit' ? 'visible' : 'hidden' }}><span>Bal.</span><span className="num">{fmt(t.endingBalance)}</span></div>
            </div>
            <div className="t-side">
              <div className="faint small">Credit</div>
              {side(t.credits)}
              <div className="t-fill" />
              <div className="t-row t-total"><span>Total</span><span className="num">{fmt(t.totalCredits)}</span></div>
              <div className="t-row t-balance" style={{ visibility: t.endingSide === 'credit' ? 'visible' : 'hidden' }}><span>Bal.</span><span className="num">{fmt(t.endingBalance)}</span></div>
            </div>
          </div>
        </div>
        <p className="muted small" style={{ textAlign: 'center', marginTop: 12 }}>
          The balance sits on the side with the larger total. {t.endingSide === null ? 'This account is zero.' : `Here: a ${t.endingSide} balance of ${fmt(t.endingBalance)}.`}
        </p>
      </div>
    </>
  );
}
