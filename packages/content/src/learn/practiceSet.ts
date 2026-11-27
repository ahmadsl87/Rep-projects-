/**
 * Comprehensive practice set: a month in a service business, run inside a
 * real company file (original company and narrative). Amounts come from a
 * seed, so classmates get different numbers; the expected books are computed
 * by posting the key entries with the engine.
 *
 * Checkpoints:
 *   1. Unadjusted trial balance after journalizing December's transactions
 *   2. Adjusted trial balance after the month-end adjusting entries
 *   3. Key figures from the financial statements
 *   4. Post-closing trial balance after closing the year
 */
import {
  accruedInterest,
  balanceSheet,
  Book,
  incomeStatement,
  makeFiscalYear,
  trialBalance,
  type Chart,
  type FiscalYear,
  type Minor,
  type ReportEntry,
  formatMoney,
} from '@ledgerlab/engine';
import { bad, gradeBalances, gradeNumeric, info, ok, type Grade, type KeyLine, type NumericQuestion } from '@ledgerlab/grader';
import { rng } from './rng';
import { SERVICE_CHART } from './transactions';
import type { Block } from './types';

export interface PracticeItem {
  date: string;
  text: string;
  key: KeyLine[];
}

export interface PracticeCheckpoint {
  id: 'cp1' | 'cp2' | 'cp3' | 'cp4';
  title: string;
  instructions: string;
}

export interface PracticeSetInstance {
  setId: string;
  seed: number;
  company: { name: string; chartTemplate: 'service'; industry: 'service'; firstFiscalYearStart: string; firstFiscalYearMonths: number };
  intro: Block[];
  transactions: PracticeItem[];
  adjustments: PracticeItem[];
  statementQuestions: NumericQuestion[];
  expected: { unadjusted: Map<string, Minor>; adjusted: Map<string, Minor>; postClosing: Map<string, Minor> };
  /** Account id → items that affect it: transactions only, and transactions plus adjustments. */
  whereToLook: { transactions: Map<string, string[]>; all: Map<string, string[]> };
  period: { start: string; end: string };
}

export interface PracticeSet {
  id: string;
  moduleId: string;
  title: string;
  summary: string;
  version: number;
  checkpoints: PracticeCheckpoint[];
  build(seed: number): PracticeSetInstance;
}

const $ = (m: Minor) => formatMoney(m).replace(/\.00$/, '');
const dr = (accountId: string, amount: Minor): KeyLine => ({ accountId, debit: amount, credit: 0 });
const cr = (accountId: string, amount: Minor): KeyLine => ({ accountId, debit: 0, credit: amount });

const START = '2026-12-01';
const END = '2026-12-31';
const d = (day: number) => `2026-12-${String(day).padStart(2, '0')}`;

function buildService(seed: number): PracticeSetInstance {
  const r = rng(seed);
  const stock = r.money(20000, 40000, 1000);
  const premium = r.money(80, 250, 5);
  const insurance = premium * 12;
  const lifeYears = r.pick([3, 4, 5]);
  const salvage = r.money(500, 3000, 100);
  const monthlyDep = r.money(100, 400, 10);
  const equipment = salvage + monthlyDep * lifeYears * 12;
  const down = Math.max(100000, Math.floor((equipment * 0.3) / 100000) * 100000);
  const note = equipment - down;
  const rateBp = r.pick([600, 800, 900, 1200]);
  const interest = accruedInterest({ principal: note, annualRateBp: rateBp, months: 1 }).amount;
  const rent = r.money(900, 2500, 50);
  const supplies = r.money(600, 1800, 25);
  const onHand = r.money(100, Math.floor(supplies / 200), 5);
  const contractMonth = r.money(400, 1200, 50);
  const contract = contractMonth * 4;
  const billed = r.money(3000, 9000, 50);
  const collected = Math.round((billed * r.pick([0.4, 0.5, 0.6])) / 5000) * 5000;
  const dailyWages = r.money(120, 300, 10);
  const wagesPaid = dailyWages * 10;
  const unpaidDays = r.pick([4, 5, 6, 7, 8]);
  const cashDeliveries = r.money(800, 3000, 50);
  const paidSupplier = r.money(200, Math.floor((supplies * 0.6) / 100), 25);
  const utilities = r.money(120, 400, 5);
  const dividend = r.money(300, 1500, 50);
  const unbilled = r.money(200, 1200, 50);

  const transactions: PracticeItem[] = [
    { date: d(1), text: `Issued common stock to the founders for ${$(stock)} cash.`, key: [dr('cash', stock), cr('common_stock', stock)] },
    { date: d(1), text: `Paid ${$(insurance)} for a 12-month liability insurance policy starting today.`, key: [dr('prepaid_insurance', insurance), cr('cash', insurance)] },
    {
      date: d(1),
      text: `Bought cargo bikes and equipment for ${$(equipment)}: ${$(down)} in cash and a two-year, ${rateBp / 100}% note payable for the rest (interest is paid when the note matures).`,
      key: [dr('equipment', equipment), cr('cash', down), cr('notes_payable_lt', note)],
    },
    { date: d(2), text: `Paid December rent for the depot, ${$(rent)}.`, key: [dr('rent_expense', rent), cr('cash', rent)] },
    { date: d(4), text: `Bought delivery supplies (bags, straps, labels) on account, ${$(supplies)}.`, key: [dr('supplies', supplies), cr('accounts_payable', supplies)] },
    { date: d(8), text: `A law firm paid ${$(contract)} in advance for four months of courier service, December through March.`, key: [dr('cash', contract), cr('unearned_revenue', contract)] },
    { date: d(12), text: `Billed business customers ${$(billed)} for deliveries made so far, payable in 30 days.`, key: [dr('accounts_receivable', billed), cr('service_revenue', billed)] },
    { date: d(15), text: `Paid riders’ wages for the first 10 working days, ${$(wagesPaid)} (${$(dailyWages)} per day for the whole team).`, key: [dr('wages_expense', wagesPaid), cr('cash', wagesPaid)] },
    { date: d(18), text: `Collected ${$(cashDeliveries)} cash for same-day deliveries.`, key: [dr('cash', cashDeliveries), cr('service_revenue', cashDeliveries)] },
    { date: d(22), text: `Received ${$(collected)} from customers billed on December 12.`, key: [dr('cash', collected), cr('accounts_receivable', collected)] },
    { date: d(26), text: `Paid the supplies vendor ${$(paidSupplier)} on account.`, key: [dr('accounts_payable', paidSupplier), cr('cash', paidSupplier)] },
    { date: d(29), text: `Paid the December electricity and phone bill, ${$(utilities)}.`, key: [dr('utilities_expense', utilities), cr('cash', utilities)] },
    { date: d(30), text: `Declared and paid a dividend of ${$(dividend)}.`, key: [dr('dividends', dividend), cr('cash', dividend)] },
  ];

  const adjustments: PracticeItem[] = [
    { date: END, text: `One month of the insurance policy has expired.`, key: [dr('insurance_expense', premium), cr('prepaid_insurance', premium)] },
    { date: END, text: `A count shows ${$(onHand)} of supplies still on hand.`, key: [dr('supplies_expense', supplies - onHand), cr('supplies', supplies - onHand)] },
    {
      date: END,
      text: `Depreciate the equipment for one month, straight-line: useful life ${lifeYears} years, salvage value ${$(salvage)}.`,
      key: [dr('depreciation_expense', monthlyDep), cr('accum_dep_equipment', monthlyDep)],
    },
    { date: END, text: `One of the four months paid for by the law firm has been delivered.`, key: [dr('unearned_revenue', contractMonth), cr('service_revenue', contractMonth)] },
    { date: END, text: `Riders have worked ${unpaidDays} days since the last payday; they will be paid in January.`, key: [dr('wages_expense', dailyWages * unpaidDays), cr('wages_payable', dailyWages * unpaidDays)] },
    { date: END, text: `One month of interest has built up on the note payable.`, key: [dr('interest_expense', interest), cr('interest_payable', interest)] },
    { date: END, text: `Deliveries worth ${$(unbilled)} were made on December 30–31 but not yet billed.`, key: [dr('accounts_receivable', unbilled), cr('service_revenue', unbilled)] },
  ];

  // The expected books.
  const fy = makeFiscalYear(START, { months: 1, id: 'FY2026' });
  const book = new Book({ chart: SERVICE_CHART, fiscalYears: [fy] });
  for (const t of transactions) book.postOrThrow({ date: t.date, entryType: 'standard', lines: t.key });
  for (const a of adjustments) book.postOrThrow({ date: a.date, entryType: 'adjusting', lines: a.key });
  const balances = (kind: 'unadjusted' | 'adjusted' | 'post_closing') =>
    new Map(trialBalance(SERVICE_CHART, book.entries, { asOf: END, kind, periodStart: START }).rows.map((row) => [row.account.id, row.debit - row.credit]));
  const unadjusted = balances('unadjusted');
  const adjusted = balances('adjusted');
  const is = incomeStatement(SERVICE_CHART, book.entries, { from: START, to: END });
  const bs = balanceSheet(SERVICE_CHART, book.entries, { asOf: END });
  book.closeFiscalYear('FY2026');
  const postClosing = balances('post_closing');

  // Keep descriptions short in feedback: cut at a word boundary, no trailing period.
  const short = (text: string) => {
    const t = text.replace(/\.$/, '');
    if (t.length <= 90) return t;
    const cut = t.slice(0, 88);
    return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,:;]$/, '')} …`;
  };
  const index = (items: PracticeItem[], label: string, into: Map<string, string[]>) => {
    for (const it of items) {
      for (const l of it.key) {
        const list = into.get(l.accountId) ?? [];
        list.push(`Dec ${Number(it.date.slice(8))}${label}: ${short(it.text)}`);
        into.set(l.accountId, list);
      }
    }
    return into;
  };
  const whereTransactions = index(transactions, '', new Map());
  const whereAll = index(adjustments, ' (adjustment)', index(transactions, '', new Map()));

  const statementQuestions: NumericQuestion[] = [
    { id: 'ni', label: 'Net income for December', answer: is.netIncome, mistakes: [{ value: is.netIncome - dividend, message: 'Dividends do not reduce net income.' }] },
    { id: 're', label: 'Retained earnings, December 31', answer: bs.retainedEarnings, explain: 'The company is new, so beginning retained earnings are zero: net income − dividends.' },
    { id: 'ta', label: 'Total assets, December 31', answer: bs.totalAssets, mistakes: [{ value: bs.totalAssets + monthlyDep, message: 'Subtract accumulated depreciation from equipment.' }] },
    { id: 'tl', label: 'Total liabilities, December 31', answer: bs.totalLiabilities },
    { id: 'te', label: 'Total stockholders’ equity, December 31', answer: bs.totalEquity },
  ];

  const company = { name: 'Hillside Bicycle Courier, Inc.', chartTemplate: 'service' as const, industry: 'service' as const, firstFiscalYearStart: START, firstFiscalYearMonths: 1 };
  const intro: Block[] = [
    {
      t: 'p',
      text: '**Hillside Bicycle Courier, Inc.** delivers documents and parcels by cargo bike. It starts business on December 1, 2026 and uses a **December 31 year end**, so its first fiscal year is just one month long.',
    },
    {
      t: 'list',
      ordered: true,
      items: [
        'Journalize December’s transactions in **Journal → New entry** (entry type **Standard**). Use the accounts in the chart; record delivery fees in **Service Revenue** and riders’ pay in **Salaries and Wages Expense**. Then run **Checkpoint 1**.',
        'Record the month-end **adjusting entries** dated December 31 (entry type **Adjusting**; the **Adjusting entries** tab calculates the amounts). Run **Checkpoint 2**.',
        'Prepare the statements in **Reports** and enter the key figures in **Checkpoint 3**.',
        'Close the year in **Company → Periods & year-end**, review the post-closing trial balance, and run **Checkpoint 4**.',
      ],
    },
    { t: 'callout', tone: 'tip', text: 'Made a mistake in a posted entry? Void it from the General journal and enter it again. That is how real accountants correct errors.' },
  ];

  return {
    setId: SERVICE_MONTH.id,
    seed,
    company,
    intro,
    transactions,
    adjustments,
    statementQuestions,
    expected: { unadjusted, adjusted, postClosing },
    whereToLook: { transactions: whereTransactions, all: whereAll },
    period: { start: START, end: END },
  };
}

export const SERVICE_MONTH: PracticeSet = {
  id: 'ps.service-month',
  moduleId: 'm5',
  title: 'Practice set: Hillside Bicycle Courier (December)',
  summary: 'A full accounting cycle in a real company file: journalize, post, adjust, prepare statements and close.',
  version: 1,
  checkpoints: [
    { id: 'cp1', title: 'Unadjusted trial balance', instructions: 'After journalizing all December transactions.' },
    { id: 'cp2', title: 'Adjusted trial balance', instructions: 'After posting the seven adjusting entries.' },
    { id: 'cp3', title: 'Financial statement figures', instructions: 'From your income statement and balance sheet.' },
    { id: 'cp4', title: 'Closing and post-closing trial balance', instructions: 'After closing the fiscal year.' },
  ],
  build: buildService,
};

export const PRACTICE_SETS: PracticeSet[] = [SERVICE_MONTH];

/** "ps:<setId>:<seed>" stored in the company file. */
export const practiceRef = (set: PracticeSet, seed: number) => `ps:${set.id}:${seed}`;

export function parsePracticeRef(ref: string | null | undefined): { set: PracticeSet; seed: number } | null {
  const m = /^ps:([\w.-]+):(\d+)$/.exec(ref ?? '');
  if (!m) return null;
  const set = PRACTICE_SETS.find((s) => s.id === m[1]);
  return set ? { set, seed: Number(m[2]) } : null;
}

export interface StudentBooks {
  chart: Chart;
  entries: readonly ReportEntry[];
  fiscalYears: readonly FiscalYear[];
}

/** Grade one checkpoint against the student's own company file. */
export function checkPracticeCheckpoint(
  inst: PracticeSetInstance,
  checkpoint: PracticeCheckpoint['id'],
  books: StudentBooks,
  statementAnswers: Record<string, number | null | undefined> = {},
  format?: (m: Minor) => string,
): Grade {
  const { start, end } = inst.period;
  const studentBalances = (kind: 'unadjusted' | 'adjusted' | 'post_closing') =>
    new Map(trialBalance(books.chart, books.entries, { asOf: end, kind, periodStart: start }).rows.map((row) => [row.account.id, row.debit - row.credit]));
  const opts = (stage: 'transactions' | 'all') => ({ whereToLook: inst.whereToLook[stage], revealExpected: false, ...(format && { format }) });
  const inPeriod = books.entries.filter((e) => e.date >= start && e.date <= end);
  const nothingPosted = (): Grade => ({
    score: 0,
    maxScore: inst.expected.unadjusted.size,
    correct: false,
    feedback: [bad('PS_EMPTY', `No entries dated ${start} to ${end} have been posted yet. Journalize the December transactions first (Journal → New entry), then check again.`)],
  });

  switch (checkpoint) {
    case 'cp1': {
      if (inPeriod.length === 0) return nothingPosted();
      const g = gradeBalances(inst.expected.unadjusted, studentBalances('unadjusted'), books.chart, opts('transactions'));
      const adjustingSoFar = inPeriod.some((e) => e.entryType === 'adjusting');
      if (!g.correct && !adjustingSoFar) g.feedback.splice(1, 0, info('PS_HINT_UNADJ', 'Compare each account with the transaction list. Typical causes: a missed transaction, an amount typed wrongly, or debit and credit swapped.'));
      return g;
    }
    case 'cp2': {
      if (inPeriod.length === 0) return nothingPosted();
      const g = gradeBalances(inst.expected.adjusted, studentBalances('adjusted'), books.chart, opts('all'));
      const adjustments = inPeriod.filter((e) => e.entryType === 'adjusting');
      if (adjustments.length === 0) g.feedback.splice(1, 0, bad('PS_NO_ADJUSTING', 'No entries of type Adjusting were found. Record the month-end adjustments with entry type “Adjusting” so they appear in the right column of the worksheet.'));
      else if (adjustments.some((e) => e.date !== end)) g.feedback.splice(1, 0, info('PS_ADJ_DATE', 'Adjusting entries are normally dated on the last day of the period (December 31).'));
      return g;
    }
    case 'cp3':
      return gradeNumeric(inst.statementQuestions, statementAnswers, format);
    case 'cp4': {
      const fy = books.fiscalYears.find((y) => y.startDate === start);
      const g = gradeBalances(inst.expected.postClosing, studentBalances('post_closing'), books.chart, opts('all'));
      if (!fy || fy.status !== 'closed') {
        g.feedback.splice(1, 0, bad('PS_NOT_CLOSED', 'The fiscal year has not been closed yet. Use Company → Periods & year-end → Close fiscal year.'));
        return { ...g, correct: false, score: Math.min(g.score, g.maxScore - 1) };
      }
      g.feedback.splice(1, 0, ok('PS_CLOSED', 'The fiscal year is closed: revenues, expenses and dividends have been moved into Retained Earnings.'));
      return g;
    }
  }
}
