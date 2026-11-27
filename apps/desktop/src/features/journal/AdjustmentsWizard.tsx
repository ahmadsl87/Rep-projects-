/**
 * Adjusting-entries wizard: choose the kind of adjustment, fill in the facts,
 * see the calculation and the resulting entry ("Show me the entry"), then
 * post it as an Adjusting entry dated the end of the period.
 */
import {
  accountTotals,
  accruedExpense,
  accruedInterest,
  accruedRevenue,
  AdjustmentError,
  prepaidExpired,
  straightLineDepreciation,
  suppliesUsed,
  unearnedEarned,
  type Account,
  type AdjustmentCalc,
  formatMoney,
  percentOfSales,
  type AdjustmentKind,
  type Chart,
  type Period,
  type PostedEntry,
} from '@ledgerlab/engine';
import { useMemo, useState } from 'react';
import { AccountPicker } from '../../components/AccountPicker';
import { Icon } from '../../components/Icon';
import { Issues } from '../../components/Issues';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { useAccountLabel, useMoney } from '../../lib/format';
import { useCompanyMutation } from '../../session/queries';
import { useOpenSession } from '../../session/SessionContext';

type WizardKind = AdjustmentKind | 'bad_debts';

interface KindInfo {
  kind: WizardKind;
  title: string;
  hint: string;
  debit: string;
  credit: string;
}

const KINDS: KindInfo[] = [
  { kind: 'prepaid_expired', title: 'Prepaid expense used', hint: 'Insurance, rent or other costs paid in advance', debit: 'Expense', credit: 'Prepaid asset' },
  { kind: 'supplies_used', title: 'Supplies used', hint: 'Balance minus the count on hand', debit: 'Supplies Expense', credit: 'Supplies' },
  { kind: 'depreciation', title: 'Depreciation (straight-line)', hint: 'Spread an asset’s cost over its life', debit: 'Depreciation Expense', credit: 'Accumulated Depreciation' },
  { kind: 'unearned_earned', title: 'Unearned revenue earned', hint: 'Customer paid in advance; part now delivered', debit: 'Unearned Revenue', credit: 'Revenue' },
  { kind: 'accrued_revenue', title: 'Accrued revenue', hint: 'Work done but not yet billed', debit: 'Receivable', credit: 'Revenue' },
  { kind: 'accrued_expense', title: 'Accrued expense (wages)', hint: 'Cost incurred but not yet paid', debit: 'Expense', credit: 'Payable' },
  { kind: 'accrued_interest', title: 'Accrued interest', hint: 'Interest built up on a note payable', debit: 'Interest Expense', credit: 'Interest Payable' },
  { kind: 'bad_debts', title: 'Bad debts (allowance method)', hint: 'Percentage of sales or aging of receivables', debit: 'Bad Debt Expense', credit: 'Allowance for Doubtful Accounts' },
];

/** Find a likely account: by system role, then by name pattern, then by subtype. */
function suggest(chart: Chart, opts: { role?: Account['systemRole']; name?: RegExp; subtypes?: Account['subtype'][] }): string {
  const usable = chart.accounts.filter((a) => a.isActive && !a.isHeader);
  return (
    (opts.role && usable.find((a) => a.systemRole === opts.role)?.id) ||
    (opts.name && usable.find((a) => opts.name!.test(a.name) && (!opts.subtypes || opts.subtypes.includes(a.subtype)))?.id) ||
    (opts.subtypes && usable.find((a) => opts.subtypes!.includes(a.subtype))?.id) ||
    ''
  );
}

interface Form {
  debit: string;
  credit: string;
  a: number; // main amount (cost, balance, received, principal, daily rate, amount)
  b: number; // secondary amount (on hand, salvage)
  n1: number; // total months / units / life (years) / days / rate %
  n2: number; // months used / units delivered / months
}

function defaults(kind: WizardKind, chart: Chart, balance: (id: string) => number): Form {
  const f = (debit: string, credit: string, rest: Partial<Form> = {}): Form => ({ debit, credit, a: 0, b: 0, n1: 12, n2: 1, ...rest });
  switch (kind) {
    case 'prepaid_expired': {
      const prepaid = suggest(chart, { name: /^Prepaid Insurance/i, subtypes: ['prepaid'] }) || suggest(chart, { subtypes: ['prepaid'] });
      const name = chart.get(prepaid)?.name.replace(/^Prepaid\s+/i, '') ?? '';
      return f(suggest(chart, { name: new RegExp(`^${name}\\s+Expense`, 'i'), subtypes: ['operating_expense'] }), prepaid, { a: balance(prepaid), n1: 12, n2: 1 });
    }
    case 'supplies_used': {
      const sup = suggest(chart, { name: /^Supplies$/i }) || suggest(chart, { name: /Supplies/i, subtypes: ['prepaid', 'other_current_asset'] });
      return f(suggest(chart, { name: /^Supplies Expense/i, subtypes: ['operating_expense'] }), sup, { a: balance(sup) });
    }
    case 'depreciation': {
      // The depreciable asset with the largest balance, and its accumulated depreciation account.
      const pairs = chart.accounts.filter((a) => a.isActive && a.subtype === 'contra_asset' && /Accumulated Depreciation/i.test(a.name) && a.contraOfId);
      const best = [...pairs].sort((x, y) => balance(y.contraOfId!) - balance(x.contraOfId!))[0];
      const accum = best?.id ?? suggest(chart, { subtypes: ['contra_asset'], name: /Accumulated Depreciation/i });
      const asset = chart.get(accum)?.contraOfId ?? '';
      return f(suggest(chart, { name: /^Depreciation Expense/i }), accum, { a: balance(asset), b: 0, n1: 5, n2: 1 });
    }
    case 'unearned_earned': {
      const un = suggest(chart, { subtypes: ['unearned_revenue'] });
      return f(un, suggest(chart, { subtypes: ['operating_revenue'] }), { a: -balance(un), n1: 3, n2: 1 });
    }
    case 'accrued_revenue':
      return f(suggest(chart, { role: 'ar_control', subtypes: ['current_receivable'] }), suggest(chart, { subtypes: ['operating_revenue'] }));
    case 'accrued_expense':
      return f(suggest(chart, { name: /(Wages|Salaries)/i, subtypes: ['operating_expense'] }), suggest(chart, { name: /(Wages|Salaries).*Payable/i }) || suggest(chart, { subtypes: ['payroll_liability'] }), { n1: 1 });
    case 'bad_debts':
      // a: credit sales (n2 = 0) or required allowance (n2 = 1); n1: percentage
      return f(suggest(chart, { name: /Bad Debt/i, subtypes: ['operating_expense'] }), suggest(chart, { name: /Allowance/i, subtypes: ['contra_asset'] }), { n1: 1, n2: 0 });
    case 'accrued_interest': {
      // The note payable with the largest balance is the one most likely to be accruing interest.
      const notes = chart.accounts.filter((a) => a.isActive && !a.isHeader && /Notes? Payable/i.test(a.name));
      const note = [...notes].sort((x, y) => balance(x.id) - balance(y.id))[0]?.id ?? '';
      return f(suggest(chart, { name: /^Interest Expense/i }), suggest(chart, { name: /^Interest Payable/i }), { a: -balance(note), n1: 6, n2: 1 });
    }
  }
}

function compute(kind: WizardKind, f: Form, allowanceCredit: number): AdjustmentCalc {
  switch (kind) {
    case 'bad_debts': {
      if (f.n2 === 0) {
        const amount = percentOfSales(f.a, Math.round(f.n1 * 100));
        return { amount, formula: `${formatMoney(f.a)} credit sales × ${f.n1}% = ${formatMoney(amount)}`, explanation: 'Percentage of sales: the estimate is the expense, whatever the allowance balance is.' };
      }
      const amount = f.a - allowanceCredit;
      return {
        amount,
        formula: `${formatMoney(f.a)} required − ${allowanceCredit >= 0 ? `${formatMoney(allowanceCredit)} credit balance` : `(${formatMoney(-allowanceCredit)} debit balance)`} = ${formatMoney(amount)}`,
        explanation: 'Aging: bring the allowance up to the balance the aging schedule requires.',
      };
    }
    case 'prepaid_expired':
      return prepaidExpired({ cost: f.a, totalMonths: f.n1, monthsUsed: f.n2 });
    case 'supplies_used':
      return suppliesUsed({ balance: f.a, onHand: f.b });
    case 'depreciation':
      return straightLineDepreciation({ cost: f.a, salvage: f.b, lifeMonths: Math.round(f.n1 * 12), months: f.n2 });
    case 'unearned_earned':
      return unearnedEarned({ received: f.a, totalUnits: f.n1, unitsDelivered: f.n2 });
    case 'accrued_revenue':
      return accruedRevenue({ amount: f.a });
    case 'accrued_expense':
      return accruedExpense({ dailyRate: f.a, days: f.n1 });
    case 'accrued_interest':
      return accruedInterest({ principal: f.a, annualRateBp: Math.round(f.n1 * 100), months: f.n2 });
  }
}

export function AdjustmentsWizard({ chart, periods, entries }: { chart: Chart; periods: Period[]; entries: PostedEntry[] }) {
  const session = useOpenSession();
  const toast = useToast();
  const { fmt } = useMoney();
  const label = useAccountLabel();
  const firstOpen = periods.find((p) => p.status === 'open');
  const [date, setDate] = useState(firstOpen?.endDate ?? '');
  const totals = useMemo(() => accountTotals(entries, { to: date || undefined }), [entries, date]);
  const balance = (id: string) => {
    const t = totals.get(id);
    return t ? t.debit - t.credit : 0;
  };
  const [kind, setKind] = useState<WizardKind>('prepaid_expired');
  const [form, setForm] = useState<Form>(() => defaults('prepaid_expired', chart, balance));
  const [posted, setPosted] = useState<{ entryNo: number } | null>(null);
  const info = KINDS.find((k) => k.kind === kind)!;

  const choose = (k: WizardKind) => {
    setKind(k);
    setForm(defaults(k, chart, balance));
    setPosted(null);
  };
  const set = (patch: Partial<Form>) => {
    setForm((f) => ({ ...f, ...patch }));
    setPosted(null);
  };

  let calc: AdjustmentCalc | null = null;
  let calcError: string | null = null;
  try {
    calc = compute(kind, form, -balance(form.credit));
    if (calc.amount <= 0) calcError = 'The amount works out to zero. Check the inputs.';
  } catch (e) {
    calcError = e instanceof AdjustmentError ? e.message : 'Fill in the amounts.';
  }
  const debitAcct = chart.get(form.debit);
  const creditAcct = chart.get(form.credit);
  const ready = calc !== null && !calcError && debitAcct && creditAcct && date;

  // Effect of forgetting this adjustment: each element is misstated by the opposite of the entry's effect.
  const omitted = (() => {
    if (!ready || !calc) return null;
    const delta = { 'net income': 0, assets: 0, liabilities: 0 };
    for (const [a, sign] of [[debitAcct!, 1], [creditAcct!, -1]] as const) {
      if (a.type === 'asset') delta.assets += sign;
      else if (a.type === 'liability') delta.liabilities -= sign;
      else delta['net income'] -= sign;
    }
    const parts = Object.entries(delta)
      .filter(([, d]) => d !== 0)
      .map(([name, d]) => `${name} ${d > 0 ? 'understated' : 'overstated'}`);
    return parts.length ? `${parts.join(', ')}, each by ${fmt(calc.amount, { symbol: true })}.` : null;
  })();

  const post = useCompanyMutation(() =>
    session.file.post({
      date,
      entryType: 'adjusting',
      memo: `${info.title}: ${calc!.formula}`,
      lines: [
        { accountId: form.debit, debit: calc!.amount, credit: 0 },
        { accountId: form.credit, debit: 0, credit: calc!.amount },
      ],
      source: 'manual',
    }),
  );

  const doPost = async () => {
    const r = await post.mutateAsync(undefined);
    if (r.ok) {
      toast(`Adjusting entry #${r.entry.entryNo} posted`);
      setPosted({ entryNo: r.entry.entryNo });
    } else toast(r.errors[0]?.message ?? 'Not posted', 'error');
  };

  const num = (value: number, onChange: (n: number) => void, aria: string, step = 1) => (
    <input className="input num" type="number" min={0} step={step} value={Number.isFinite(value) ? value : ''} aria-label={aria} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} />
  );
  const money = (value: number, onChange: (n: number) => void, aria: string) => <MoneyInput value={value} ariaLabel={aria} onChange={(m) => onChange(m)} />;

  return (
    <div className="adj-layout">
      <div className="card adj-kinds" role="radiogroup" aria-label="Kind of adjustment">
        {KINDS.map((k) => (
          <button key={k.kind} role="radio" aria-checked={kind === k.kind} className="adj-kind" onClick={() => choose(k.kind)}>
            <strong>{k.title}</strong>
            <span className="muted small">{k.hint}</span>
          </button>
        ))}
      </div>

      <div className="stack">
        <section className="card card-body stack" aria-label="Adjustment details">
          <h2>{info.title}</h2>
          <div className="form-grid">
            <label className="field"><span>Date (end of period)</span><input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <span />
            <label className="field"><span>Debit: {info.debit}</span><AccountPicker chart={chart} value={form.debit} onChange={(id) => set({ debit: id })} ariaLabel="Debit account" /></label>
            <label className="field"><span>Credit: {info.credit}</span><AccountPicker chart={chart} value={form.credit} onChange={(id) => set({ credit: id })} ariaLabel="Credit account" /></label>
          </div>
          <div className="form-grid">
            {kind === 'prepaid_expired' && (
              <>
                <label className="field"><span>Amount prepaid</span>{money(form.a, (a) => set({ a }), 'Amount prepaid')}</label>
                <label className="field"><span>Coverage period (months)</span>{num(form.n1, (n1) => set({ n1 }), 'Coverage period in months')}</label>
                <label className="field"><span>Months used this period</span>{num(form.n2, (n2) => set({ n2 }), 'Months used')}</label>
              </>
            )}
            {kind === 'supplies_used' && (
              <>
                <label className="field"><span>Supplies balance (from the ledger)</span>{money(form.a, (a) => set({ a }), 'Supplies balance')}</label>
                <label className="field"><span>Supplies on hand (count)</span>{money(form.b, (b) => set({ b }), 'Supplies on hand')}</label>
              </>
            )}
            {kind === 'depreciation' && (
              <>
                <label className="field"><span>Cost of the asset</span>{money(form.a, (a) => set({ a }), 'Asset cost')}</label>
                <label className="field"><span>Salvage value</span>{money(form.b, (b) => set({ b }), 'Salvage value')}</label>
                <label className="field"><span>Useful life (years)</span>{num(form.n1, (n1) => set({ n1 }), 'Useful life in years')}</label>
                <label className="field"><span>Months to depreciate</span>{num(form.n2, (n2) => set({ n2 }), 'Months to depreciate')}</label>
              </>
            )}
            {kind === 'unearned_earned' && (
              <>
                <label className="field"><span>Amount received in advance</span>{money(form.a, (a) => set({ a }), 'Amount received in advance')}</label>
                <label className="field"><span>Months (or jobs) paid for</span>{num(form.n1, (n1) => set({ n1 }), 'Months paid for')}</label>
                <label className="field"><span>Delivered so far</span>{num(form.n2, (n2) => set({ n2 }), 'Delivered so far')}</label>
              </>
            )}
            {kind === 'accrued_revenue' && <label className="field"><span>Amount earned, not yet recorded</span>{money(form.a, (a) => set({ a }), 'Amount earned')}</label>}
            {kind === 'accrued_expense' && (
              <>
                <label className="field"><span>Cost per day</span>{money(form.a, (a) => set({ a }), 'Cost per day')}</label>
                <label className="field"><span>Days since last payment</span>{num(form.n1, (n1) => set({ n1 }), 'Days since last payment')}</label>
              </>
            )}
            {kind === 'bad_debts' && (
              <>
                <label className="field"><span>Method</span>
                  <select className="input" value={form.n2} onChange={(e) => set({ n2: Number(e.target.value), a: 0 })}>
                    <option value={0}>Percentage of credit sales</option>
                    <option value={1}>Aging of receivables (required balance)</option>
                  </select>
                </label>
                {form.n2 === 0 ? (
                  <>
                    <label className="field"><span>Credit sales for the period</span>{money(form.a, (a) => set({ a }), 'Credit sales')}</label>
                    <label className="field"><span>Estimated uncollectible (%)</span>{num(form.n1, (n1) => set({ n1 }), 'Uncollectible percentage', 0.1)}</label>
                  </>
                ) : (
                  <label className="field"><span>Required allowance (from the aging schedule)</span>{money(form.a, (a) => set({ a }), 'Required allowance')}</label>
                )}
              </>
            )}
            {kind === 'accrued_interest' && (
              <>
                <label className="field"><span>Principal</span>{money(form.a, (a) => set({ a }), 'Principal')}</label>
                <label className="field"><span>Annual rate (%)</span>{num(form.n1, (n1) => set({ n1 }), 'Annual interest rate', 0.25)}</label>
                <label className="field"><span>Months of interest</span>{num(form.n2, (n2) => set({ n2 }), 'Months of interest')}</label>
              </>
            )}
          </div>
        </section>

        <section className="card" aria-label="Show me the entry">
          <div className="card-head"><Icon name="journal" size={16} /><h3>Show me the entry</h3></div>
          <div className="card-body stack">
            {calcError ? (
              <Issues errors={[{ code: 'JE_LINE_EMPTY', severity: 'error', message: calcError }]} />
            ) : (
              <>
                <p className="small"><strong>Calculation: </strong><span data-testid="adj-formula">{calc!.formula}</span></p>
                <table className="grid fixed">
                  <thead><tr><th>{date} · Adjusting</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead>
                  <tbody>
                    <tr><td>{debitAcct ? label(debitAcct) : 'Choose the debit account'}</td><td className="num">{fmt(calc!.amount)}</td><td /></tr>
                    <tr><td className="indent">{creditAcct ? label(creditAcct) : 'Choose the credit account'}</td><td /><td className="num">{fmt(calc!.amount)}</td></tr>
                  </tbody>
                </table>
                <p className="muted small">{calc!.explanation}</p>
                {omitted && <p className="small"><strong>If this adjustment were forgotten: </strong>{omitted}</p>}
              </>
            )}
            {posted && <Issues okText={`Adjusting entry #${posted.entryNo} posted. It appears in the Adjustments columns of the worksheet.`} />}
            <div className="row">
              <button className="btn btn-post" disabled={!ready || post.isPending} onClick={() => void doPost()}>
                <Icon name="check" size={16} /> Post adjusting entry
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
