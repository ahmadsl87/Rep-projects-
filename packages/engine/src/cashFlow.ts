/**
 * Statement of cash flows (Module 13), built from the journal.
 *
 * Every entry that changes cash is analysed: its other lines are grouped by
 * activity (operating, investing, financing), and the cash attributed to an
 * activity is minus the net debit of that activity's lines. Because an
 * entry's non-cash lines always sum to minus the change in cash, the three
 * activities add up exactly to the change in cash.
 *
 * Two rules keep the classification right:
 *  - gains and losses in an entry that also touches investing or financing
 *    accounts belong to that activity (the cash from selling equipment is all
 *    investing, not part gain);
 *  - bond discount/premium amortized in an interest entry belongs to
 *    operating (interest paid is operating under US GAAP).
 *
 * The indirect method starts from net income, adds back depreciation and
 * amortization, reverses gains and losses, and adjusts for changes in
 * operating current assets and liabilities. Anything else that made net
 * income differ from operating cash (such as bond discount amortization) is
 * shown as "Other noncash items" so the two methods always reconcile.
 */
import type { Account, Chart } from './accounts';
import { accountTotals } from './balances';
import { addDays, isWithin, type IsoDate } from './dates';
import type { ReportEntry } from './journal';
import { allocate, type Minor } from './money';
import { incomeStatement } from './statements/incomeStatement';

export type Activity = 'operating' | 'investing' | 'financing';

const OPERATING_SUBTYPES = new Set(['current_receivable', 'inventory', 'prepaid', 'other_current_asset', 'current_liability', 'unearned_revenue', 'payroll_liability']);
const INVESTING_SUBTYPES = new Set(['short_term_investment', 'long_term_investment', 'ppe', 'intangible', 'other_asset']);

/** Which activity an account's changes belong to; null for cash itself and closing-only accounts. */
export function activityOf(chart: Chart, a: Account): Activity | 'cash' | null {
  if (a.subtype === 'cash') return 'cash';
  if (a.subtype === 'income_summary') return null;
  if (a.type === 'revenue' || a.type === 'expense') return 'operating';
  if (a.type === 'equity') return 'financing';
  if (/Notes Payable/i.test(a.name) || /Dividends Payable/i.test(a.name)) return 'financing';
  if (a.subtype === 'contra_asset') {
    const base = a.contraOfId ? chart.get(a.contraOfId) : undefined;
    return base ? activityOf(chart, base) : 'investing';
  }
  if (OPERATING_SUBTYPES.has(a.subtype)) return 'operating';
  if (INVESTING_SUBTYPES.has(a.subtype)) return 'investing';
  if (a.subtype === 'long_term_liability' || a.subtype === 'contra_liability') return 'financing';
  return 'operating';
}

const isGainLoss = (a: Account) => a.subtype === 'gain' || a.subtype === 'loss';
const isBondAdjunct = (a: Account) => a.subtype === 'contra_liability' || /Premium on Bonds/i.test(a.name);
const isInterest = (a: Account) => /Interest/i.test(a.name) && (a.type === 'expense' || a.type === 'revenue');

/** A readable family name for an investing or financing account (contra accounts and paid-in capital go with their base account). */
function familyOf(chart: Chart, a: Account): string {
  if (a.contraOfId) return chart.get(a.contraOfId)?.name ?? a.name;
  if (/Premium on Bonds/i.test(a.name)) return chart.accounts.find((x) => /^Bonds Payable/i.test(x.name))?.name ?? 'Bonds Payable';
  if (a.subtype === 'apic' || a.subtype === 'paid_in_capital') {
    if (/Treasury/i.test(a.name)) return 'Treasury Stock';
    if (/Preferred/i.test(a.name)) return 'Preferred Stock';
    if (/Distributable/i.test(a.name)) return 'Common Stock';
    return 'Common Stock';
  }
  if (a.subtype === 'dividends' || /Dividends Payable/i.test(a.name)) return 'Dividends';
  return a.name;
}

type DirectGroup = 'customers' | 'suppliers' | 'employees' | 'interest' | 'taxes' | 'other';
function directGroupOf(a: Account): DirectGroup {
  if (isInterest(a) || /Interest (Payable|Receivable)/i.test(a.name) || isBondAdjunct(a)) return 'interest';
  if (/Income Tax/i.test(a.name)) return 'taxes';
  if (a.type === 'revenue' || a.subtype === 'current_receivable' || a.subtype === 'unearned_revenue') return 'customers';
  if (a.subtype === 'inventory' || a.subtype === 'cogs' || a.subtype === 'contra_cogs' || /Accounts Payable/i.test(a.name)) return 'suppliers';
  if (a.subtype === 'payroll_liability' || /Wages|Salar|Payroll/i.test(a.name)) return 'employees';
  if (a.subtype === 'contra_asset') return 'customers'; // allowance for doubtful accounts
  return 'other';
}

const DIRECT_LABELS: Record<DirectGroup, [string, string]> = {
  customers: ['Cash received from customers', 'Cash refunded to customers'],
  suppliers: ['Cash received from suppliers', 'Cash paid to suppliers'],
  employees: ['Cash received from employees', 'Cash paid to employees'],
  interest: ['Interest received', 'Interest paid'],
  taxes: ['Income tax refunds received', 'Income taxes paid'],
  other: ['Other operating receipts', 'Cash paid for other operating expenses'],
};

export interface CashFlowLine {
  label: string;
  amount: Minor;
  /** Account ids behind the line (for drill-down). */
  accountIds?: string[];
}

export interface CashFlowStatement {
  from: IsoDate;
  to: IsoDate;
  netIncome: Minor;
  operating: { indirect: CashFlowLine[]; direct: CashFlowLine[]; total: Minor };
  investing: { lines: CashFlowLine[]; total: Minor };
  financing: { lines: CashFlowLine[]; total: Minor };
  netChange: Minor;
  beginningCash: Minor;
  endingCash: Minor;
  /** Investing and financing transactions with no cash (e.g. stock issued for land). */
  noncash: CashFlowLine[];
  /** Other noncash items needed to reconcile the indirect method (0 in most textbook problems). */
  otherNoncash: Minor;
}

export function cashFlowStatement(chart: Chart, entries: readonly ReportEntry[], options: { from: IsoDate; to: IsoDate }): CashFlowStatement {
  const { from, to } = options;
  const inRange = entries.filter((e) => isWithin(e.date, from, to) && e.entryType !== 'closing');
  const acct = (id: string) => chart.get(id);
  const totals: Record<Activity, Minor> = { operating: 0, investing: 0, financing: 0 };
  const families = { investing: new Map<string, { amount: Minor; ids: Set<string> }>(), financing: new Map<string, { amount: Minor; ids: Set<string> }>() };
  const direct = new Map<DirectGroup, Minor>();
  const noncash: CashFlowLine[] = [];

  for (const e of inRange) {
    const lines = e.lines.map((l) => ({ ...l, account: acct(l.accountId) })).filter((l): l is typeof l & { account: Account } => !!l.account);
    const cashNet = lines.filter((l) => activityOf(chart, l.account) === 'cash').reduce((s, l) => s + l.debit - l.credit, 0);
    const others = lines.filter((l) => activityOf(chart, l.account) !== 'cash' && activityOf(chart, l.account) !== null);
    const hasIS = others.some((l) => (l.account.type === 'revenue' || l.account.type === 'expense') && !isGainLoss(l.account));
    // Activity of each line after the two rules.
    const nonOp = new Map<Activity, Minor>();
    for (const l of others) {
      const act = activityOf(chart, l.account) as Activity;
      if (act !== 'operating') nonOp.set(act, (nonOp.get(act) ?? 0) + Math.abs(l.debit - l.credit));
    }
    const dominant = [...nonOp.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    const activity = (a: Account): Activity => {
      if (isGainLoss(a) && dominant) return dominant;
      if (isBondAdjunct(a) && hasIS && others.some((l) => isInterest(l.account))) return 'operating';
      return activityOf(chart, a) as Activity;
    };

    if (cashNet === 0) {
      // No cash: report significant noncash investing/financing transactions.
      const inv = others.filter((l) => activity(l.account) === 'investing');
      const fin = others.filter((l) => activity(l.account) === 'financing');
      if (inv.length && fin.length) {
        const amount = inv.reduce((s, l) => s + l.debit, 0) || inv.reduce((s, l) => s + l.credit, 0);
        noncash.push({ label: e.memo ?? `${inv.map((l) => l.account.name).join(', ')} / ${fin.map((l) => l.account.name).join(', ')}`, amount });
      }
      continue;
    }
    // Cash is attributed to the lines on the other side of the entry (what the cash paid for, or came from),
    // in proportion to their amounts. Lines on the same side as cash are noncash parts of the transaction.
    if (others.length === 0) continue; // a transfer between cash accounts
    const inflow = cashNet > 0;
    const opposite = others.filter((l) => (inflow ? l.credit > 0 : l.debit > 0));
    const same = others.filter((l) => (inflow ? l.debit > 0 : l.credit > 0));
    const amt = (l: (typeof others)[number]) => Math.abs(l.debit - l.credit);
    const shares = allocate(Math.abs(cashNet), opposite.map(amt));
    const sign = inflow ? 1 : -1;
    // Gains and losses join the family of the largest line in their activity.
    const famFor = (l: (typeof others)[number], act: Activity) => {
      if (!isGainLoss(l.account)) return familyOf(chart, l.account);
      const big = others.filter((x) => activity(x.account) === act && !isGainLoss(x.account)).sort((a, b) => amt(b) - amt(a))[0];
      return familyOf(chart, big?.account ?? l.account);
    };
    opposite.forEach((l, k) => {
      const cash = sign * (shares[k] as Minor);
      const act = activity(l.account);
      totals[act] += cash;
      if (act === 'operating') {
        const g = directGroupOf(l.account);
        direct.set(g, (direct.get(g) ?? 0) + cash);
      } else {
        // Inflows and outflows are reported gross, so keep them apart.
        const fam = `${famFor(l, act)}|${cash > 0 ? 'in' : 'out'}`;
        const t = families[act].get(fam) ?? { amount: 0, ids: new Set<string>() };
        t.amount += cash;
        t.ids.add(l.accountId);
        families[act].set(fam, t);
      }
    });
    const noncashPart = same.filter((l) => activity(l.account) !== 'operating' && !isGainLoss(l.account) && !(l.account.subtype === 'contra_asset'));
    if (noncashPart.length && opposite.some((l) => activity(l.account) !== 'operating')) {
      noncash.push({ label: `${e.memo ? `${e.memo}: ` : ''}${noncashPart.map((l) => l.account.name).join(', ')}`, amount: noncashPart.reduce((x, l) => x + amt(l), 0) });
    }
  }

  // Cash balances.
  const cashIds = chart.accounts.filter((a) => a.subtype === 'cash').map((a) => a.id);
  const cashAt = (date: IsoDate | undefined) => {
    const t = accountTotals(entries, date ? { to: date } : {});
    return cashIds.reduce((s, id) => s + (t.get(id)?.debit ?? 0) - (t.get(id)?.credit ?? 0), 0);
  };
  const beginningCash = cashAt(addDays(from, -1));
  const endingCash = cashAt(to);

  // Indirect method.
  const netIncome = incomeStatement(chart, entries, { from, to }).netIncome;
  const period = accountTotals(inRange);
  const indirect: CashFlowLine[] = [{ label: 'Net income', amount: netIncome }];
  const depIds = chart.accounts.filter((a) => a.type === 'expense' && /Depreciation|Amortization/i.test(a.name)).map((a) => a.id);
  const dep = depIds.reduce((s, id) => s + (period.get(id)?.debit ?? 0) - (period.get(id)?.credit ?? 0), 0);
  if (dep) indirect.push({ label: 'Depreciation and amortization expense', amount: dep, accountIds: depIds });
  for (const a of chart.accounts.filter(isGainLoss)) {
    const t = period.get(a.id);
    if (!t || t.debit === t.credit) continue;
    indirect.push({ label: `${a.subtype === 'gain' ? 'Deduct' : 'Add'}: ${a.name}`, amount: t.debit - t.credit, accountIds: [a.id] });
  }
  for (const a of chart.accounts) {
    if (a.type !== 'asset' && a.type !== 'liability') continue;
    if (activityOf(chart, a) !== 'operating') continue;
    const t = period.get(a.id);
    if (!t || t.debit === t.credit) continue;
    const change = t.debit - t.credit; // increase in a debit-balance account
    const increase = a.normalBalance === 'debit' ? change > 0 : change < 0;
    indirect.push({ label: `${increase ? 'Increase' : 'Decrease'} in ${a.name}`, amount: -change, accountIds: [a.id] });
  }
  const explained = indirect.reduce((s, l) => s + l.amount, 0);
  const otherNoncash = totals.operating - explained;
  if (otherNoncash !== 0) indirect.push({ label: 'Other noncash items (e.g. amortization of bond discount or premium)', amount: otherNoncash });

  const order: DirectGroup[] = ['customers', 'suppliers', 'employees', 'interest', 'taxes', 'other'];
  const directLines = order.filter((g) => (direct.get(g) ?? 0) !== 0).map((g) => ({ label: DIRECT_LABELS[g][(direct.get(g) as number) > 0 ? 0 : 1], amount: direct.get(g) as number }));
  const famLines = (m: Map<string, { amount: Minor; ids: Set<string> }>, act: Activity) =>
    [...m.entries()].filter(([, f]) => f.amount !== 0).map(([fam, f]) => ({ label: labelFor(act, fam.split('|')[0] as string, f.amount), amount: f.amount, accountIds: [...f.ids] }));

  return {
    from,
    to,
    netIncome,
    operating: { indirect, direct: directLines, total: totals.operating },
    investing: { lines: famLines(families.investing, 'investing'), total: totals.investing },
    financing: { lines: famLines(families.financing, 'financing'), total: totals.financing },
    netChange: totals.operating + totals.investing + totals.financing,
    beginningCash,
    endingCash,
    noncash,
    otherNoncash,
  };
}

function labelFor(act: Activity, family: string, amount: Minor): string {
  const name = family.toLowerCase();
  if (act === 'investing') return amount > 0 ? `Proceeds from sale of ${name}` : `Purchase of ${name}`;
  if (/^dividends$/.test(name)) return 'Dividends paid';
  if (/treasury/.test(name)) return amount > 0 ? 'Reissue of treasury stock' : 'Purchase of treasury stock';
  if (/stock/.test(name)) return amount > 0 ? `Issuance of ${name}` : `Retirement of ${name}`;
  return amount > 0 ? `Proceeds from ${name}` : `Repayment of ${name}`;
}
