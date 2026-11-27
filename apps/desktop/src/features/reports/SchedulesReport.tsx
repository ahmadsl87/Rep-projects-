/**
 * Schedules (Module 10, Appendix A): bond amortization (effective interest or
 * straight-line), installment notes, and a present/future value calculator.
 * Calculators only: they do not post; use the journal to record the entries.
 */
import { allocateDividend, annualPreferredDividend, bondPrice, bondSchedule, futureValue, futureValueOfAnnuity, installmentSchedule, presentValue, presentValueOfAnnuity } from '@ledgerlab/engine';
import { useState } from 'react';
import { MoneyInput } from '../../components/MoneyInput';
import { useMoney } from '../../lib/format';

const num = (v: string, d = 0) => (Number.isFinite(Number(v)) && v.trim() !== '' ? Number(v) : d);

export function SchedulesReport() {
  const [kind, setKind] = useState<'bond' | 'note' | 'tvm' | 'div'>('bond');
  return (
    <div className="stack">
      <div className="segmented no-print" role="group" aria-label="Schedule">
        <button aria-pressed={kind === 'bond'} onClick={() => setKind('bond')}>Bond amortization</button>
        <button aria-pressed={kind === 'note'} onClick={() => setKind('note')}>Installment note</button>
        <button aria-pressed={kind === 'tvm'} onClick={() => setKind('tvm')}>Present and future value</button>
        <button aria-pressed={kind === 'div'} onClick={() => setKind('div')}>Preferred dividends</button>
      </div>
      {kind === 'bond' && <BondSchedule />}
      {kind === 'note' && <NoteSchedule />}
      {kind === 'tvm' && <Tvm />}
      {kind === 'div' && <Dividends />}
      <p className="muted small">Calculators compute with full precision; printed present-value tables round their factors, so textbook answers can differ by a few cents.</p>
    </div>
  );
}

function BondSchedule() {
  const { fmt } = useMoney();
  const [face, setFace] = useState(10000000);
  const [stated, setStated] = useState('8');
  const [market, setMarket] = useState('10');
  const [years, setYears] = useState('5');
  const [ppy, setPpy] = useState('2');
  const [method, setMethod] = useState<'effective' | 'straight_line'>('effective');
  let content;
  try {
    const t = { face, statedBp: Math.round(num(stated) * 100), marketBp: Math.round(num(market) * 100), years: num(years), paymentsPerYear: num(ppy, 2) };
    const p = bondPrice(t);
    const rows = bondSchedule(t, method);
    content = (
      <>
        <p data-testid="bond-price">Issue price <strong>{fmt(p.price, { symbol: true })}</strong>{p.discount ? ` · discount ${fmt(p.discount)}` : p.premium ? ` · premium ${fmt(p.premium)}` : ' · at face value'} · cash interest {fmt(p.cashInterest)} a period · {p.periods} periods</p>
        <div className="table-wrap">
          <table className="grid" aria-label="Bond amortization schedule">
            <thead><tr><th className="num">Period</th><th className="num">Cash interest</th><th className="num">Interest expense</th><th className="num">{p.premium ? 'Premium' : 'Discount'} amortized</th><th className="num">Carrying value</th></tr></thead>
            <tbody>
              <tr><td className="num">0</td><td /><td /><td /><td className="num">{fmt(p.price)}</td></tr>
              {rows.map((r) => <tr key={r.period}><td className="num">{r.period}</td><td className="num">{fmt(r.cashInterest)}</td><td className="num">{fmt(r.interestExpense)}</td><td className="num">{fmt(Math.abs(r.amortization))}</td><td className="num">{fmt(r.carrying)}</td></tr>)}
            </tbody>
            <tfoot><tr><td>Total</td><td className="num">{fmt(rows.reduce((s, r) => s + r.cashInterest, 0))}</td><td className="num">{fmt(rows.reduce((s, r) => s + r.interestExpense, 0))}</td><td className="num">{fmt(Math.abs(rows.reduce((s, r) => s + r.amortization, 0)))}</td><td /></tr></tfoot>
          </table>
        </div>
      </>
    );
  } catch (e) {
    content = <p className="muted">{e instanceof Error ? e.message : String(e)}</p>;
  }
  return (
    <section className="card card-body stack" aria-label="Bond amortization">
      <div className="form-grid">
        <label className="field"><span>Face value</span><MoneyInput value={face} ariaLabel="Face value" onChange={setFace} /></label>
        <label className="field"><span>Stated rate (% a year)</span><input className="input" value={stated} onChange={(e) => setStated(e.target.value)} /></label>
        <label className="field"><span>Market rate (% a year)</span><input className="input" value={market} onChange={(e) => setMarket(e.target.value)} /></label>
        <label className="field"><span>Term (years)</span><input className="input" value={years} onChange={(e) => setYears(e.target.value)} /></label>
        <label className="field"><span>Payments a year</span><select className="input" value={ppy} onChange={(e) => setPpy(e.target.value)}><option value="1">1 (annual)</option><option value="2">2 (semiannual)</option><option value="4">4 (quarterly)</option></select></label>
        <label className="field"><span>Amortization</span><select className="input" value={method} onChange={(e) => setMethod(e.target.value as 'effective' | 'straight_line')}><option value="effective">Effective interest</option><option value="straight_line">Straight-line</option></select></label>
      </div>
      {content}
    </section>
  );
}

function NoteSchedule() {
  const { fmt } = useMoney();
  const [principal, setPrincipal] = useState(2000000);
  const [rate, setRate] = useState('8');
  const [years, setYears] = useState('3');
  const [ppy, setPpy] = useState('12');
  let content;
  try {
    const rows = installmentSchedule(principal, Math.round(num(rate) * 100), num(years), num(ppy, 12));
    content = (
      <div className="table-wrap">
        <table className="grid" aria-label="Installment schedule">
          <thead><tr><th className="num">Payment</th><th className="num">Amount</th><th className="num">Interest</th><th className="num">Principal</th><th className="num">Balance</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.period}><td className="num">{r.period}</td><td className="num">{fmt(r.payment)}</td><td className="num">{fmt(r.interest)}</td><td className="num">{fmt(r.principal)}</td><td className="num">{fmt(r.balance)}</td></tr>)}</tbody>
          <tfoot><tr><td>Total</td><td className="num">{fmt(rows.reduce((s, r) => s + r.payment, 0))}</td><td className="num">{fmt(rows.reduce((s, r) => s + r.interest, 0))}</td><td className="num">{fmt(principal)}</td><td /></tr></tfoot>
        </table>
      </div>
    );
  } catch (e) {
    content = <p className="muted">{e instanceof Error ? e.message : String(e)}</p>;
  }
  return (
    <section className="card card-body stack" aria-label="Installment note">
      <div className="form-grid">
        <label className="field"><span>Principal</span><MoneyInput value={principal} ariaLabel="Principal" onChange={setPrincipal} /></label>
        <label className="field"><span>Annual rate (%)</span><input className="input" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <label className="field"><span>Term (years)</span><input className="input" value={years} onChange={(e) => setYears(e.target.value)} /></label>
        <label className="field"><span>Payments a year</span><select className="input" value={ppy} onChange={(e) => setPpy(e.target.value)}><option value="1">1</option><option value="4">4</option><option value="12">12</option></select></label>
      </div>
      {content}
    </section>
  );
}

function Tvm() {
  const { fmt } = useMoney();
  const [amount, setAmount] = useState(100000);
  const [rate, setRate] = useState('8');
  const [periods, setPeriods] = useState('3');
  let rows: [string, string][] = [];
  try {
    const i = num(rate) / 100;
    const n = num(periods);
    rows = [
      ['Future value of the amount', fmt(futureValue(amount, i, n), { symbol: true })],
      ['Present value of the amount', fmt(presentValue(amount, i, n), { symbol: true })],
      ['Future value of an annuity of that amount', fmt(futureValueOfAnnuity(amount, i, n), { symbol: true })],
      ['Present value of an annuity of that amount', fmt(presentValueOfAnnuity(amount, i, n), { symbol: true })],
    ];
  } catch (e) {
    rows = [['', e instanceof Error ? e.message : String(e)]];
  }
  return (
    <section className="card card-body stack" aria-label="Present and future value">
      <div className="form-grid">
        <label className="field"><span>Amount (or payment)</span><MoneyInput value={amount} ariaLabel="TVM amount" onChange={setAmount} /></label>
        <label className="field"><span>Rate per period (%)</span><input className="input" aria-label="Rate per period" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <label className="field"><span>Periods</span><input className="input" aria-label="Periods" value={periods} onChange={(e) => setPeriods(e.target.value)} /></label>
      </div>
      <table className="grid fixed" style={{ maxWidth: 560 }} aria-label="TVM results"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v}</td></tr>)}</tbody></table>
      <p className="muted small">Annuity payments are at the end of each period (ordinary annuity).</p>
    </section>
  );
}

function Dividends() {
  const { fmt } = useMoney();
  const [shares, setShares] = useState('10000');
  const [par, setPar] = useState(10000);
  const [rate, setRate] = useState('6');
  const [cumulative, setCumulative] = useState(true);
  const [arrears, setArrears] = useState('0');
  const [total, setTotal] = useState(0);
  const terms = { shares: num(shares), par, rateBp: Math.round(num(rate) * 100), cumulative, yearsInArrears: num(arrears) };
  let rows: [string, string][];
  try {
    const a = allocateDividend(total, terms);
    rows = [
      ['Annual preferred dividend', fmt(annualPreferredDividend(terms))],
      ['To preferred: dividends in arrears', fmt(a.arrears)],
      ['To preferred: this year', fmt(a.preferredCurrent)],
      ['To common', fmt(a.common)],
      ['Arrears still owed after this dividend', fmt(a.arrearsRemaining)],
    ];
  } catch (e) {
    rows = [['', e instanceof Error ? e.message : String(e)]];
  }
  return (
    <section className="card card-body stack" aria-label="Preferred dividends">
      <div className="form-grid">
        <label className="field"><span>Preferred shares</span><input className="input" value={shares} onChange={(e) => setShares(e.target.value)} /></label>
        <label className="field"><span>Par value per share</span><MoneyInput value={par} ariaLabel="Preferred par" onChange={setPar} /></label>
        <label className="field"><span>Dividend rate (% of par)</span><input className="input" value={rate} onChange={(e) => setRate(e.target.value)} /></label>
        <label className="field"><span>Type</span><select className="input" value={cumulative ? 'c' : 'n'} onChange={(e) => setCumulative(e.target.value === 'c')}><option value="c">Cumulative</option><option value="n">Noncumulative</option></select></label>
        {cumulative && <label className="field"><span>Years in arrears</span><input className="input" value={arrears} onChange={(e) => setArrears(e.target.value)} /></label>}
        <label className="field"><span>Total dividend declared</span><MoneyInput value={total} ariaLabel="Total dividend" onChange={setTotal} /></label>
      </div>
      <table className="grid fixed" style={{ maxWidth: 560 }} aria-label="Dividend allocation"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v}</td></tr>)}</tbody></table>
    </section>
  );
}
