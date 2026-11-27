/** Module 5: Reporting financial results: statements, closing, worksheet. Original text and examples. */
import { balanceSheet, Book, buildClosingEntries, formatMoney, makeFiscalYear, type DraftEntry, type JournalLine } from '@ledgerlab/engine';
import type { ClassifyItem, NumericQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import { COMPANIES, SERVICE_CHART } from './transactions';
import type { Block, Exercise, JournalTask, Lesson } from './types';

const K = 100;
const fmt = (m: number) => formatMoney(m, { symbol: true });

const statementsLesson: Lesson = {
  id: 'm5.statements',
  moduleId: 'm5',
  kind: 'concept',
  title: 'From the adjusted trial balance to the statements',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Once the adjusting entries are posted, the **adjusted trial balance** contains every number the statements need. Prepare them in order: income statement → statement of retained earnings → balance sheet.' },
    { t: 'h', text: 'The classified balance sheet' },
    {
      t: 'list',
      items: [
        '**Current assets**: cash and assets expected to be turned into cash or used up within one year (or the operating cycle, if longer): receivables, supplies, prepaid expenses.',
        '**Non-current assets**: long-term investments, property, plant and equipment (shown net of accumulated depreciation), intangible assets.',
        '**Current liabilities**: obligations due within one year: accounts payable, wages and interest payable, unearned revenue, the current part of long-term debt.',
        '**Long-term liabilities**: obligations due after one year, such as long-term notes and bonds.',
      ],
    },
    {
      t: 'callout',
      tone: 'key',
      title: 'Two quick liquidity measures',
      text: '**Working capital = current assets − current liabilities.** **Current ratio = current assets ÷ current liabilities.** A current ratio of 2.0 means $2 of current assets for every $1 due within a year.',
    },
  ],
};

const closingLesson: Lesson = {
  id: 'm5.closing',
  moduleId: 'm5',
  kind: 'concept',
  title: 'Closing entries and the post-closing trial balance',
  minutes: 12,
  blocks: [
    { t: 'p', text: '**Temporary accounts** (revenues, expenses, dividends) measure one period’s activity. At year end their balances are moved into Retained Earnings so each new year starts at zero. **Permanent accounts** (assets, liabilities, stock, retained earnings) carry their balances forward.' },
    {
      t: 'list',
      ordered: true,
      items: [
        'Close each **revenue** account: debit it, credit **Income Summary**.',
        'Close each **expense** account: credit it, debit Income Summary.',
        'Close **Income Summary** to Retained Earnings: its balance is the net income (credit Retained Earnings) or net loss (debit).',
        'Close **Dividends** directly to Retained Earnings: debit Retained Earnings, credit Dividends.',
      ],
    },
    { t: 'callout', tone: 'tip', text: 'Income Summary is a clearing account used only during closing. Some companies skip it and close revenues and expenses straight to Retained Earnings. The result is the same.' },
    { t: 'p', text: 'After closing, a **post-closing trial balance** lists only permanent accounts. It should balance, and every temporary account should be zero. In LedgerLab, **Company → Periods & year-end → Close fiscal year** shows you the four closing entries before posting them, then closes every period in the year.' },
  ],
};

const worksheetLesson: Lesson = {
  id: 'm5.worksheet',
  moduleId: 'm5',
  kind: 'concept',
  title: 'The 10-column worksheet',
  minutes: 8,
  blocks: [
    { t: 'p', text: 'A **worksheet** is an accountant’s working paper, not a financial statement. It shows the whole end-of-period process on one page:' },
    {
      t: 'table',
      head: ['Columns', 'Contents'],
      rows: [
        ['1–2 Trial balance', 'Balances before adjustments'],
        ['3–4 Adjustments', 'The adjusting entries'],
        ['5–6 Adjusted trial balance', 'Trial balance + adjustments'],
        ['7–8 Income statement', 'Revenue and expense balances'],
        ['9–10 Balance sheet', 'Asset, liability, equity and dividends balances'],
      ],
    },
    { t: 'p', text: 'The difference between the income statement columns is net income. Adding it to the debit side of the income statement columns and the credit side of the balance sheet columns makes both pairs balance. That is a built-in check on the arithmetic.' },
    { t: 'callout', tone: 'tip', text: 'See **Reports → Worksheet** in any company file. LedgerLab builds it from your journal, with the adjustments in their own columns.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm5.worked',
  moduleId: 'm5',
  kind: 'worked_example',
  title: 'Worked example: closing the books',
  minutes: 8,
  blocks: [
    { t: 'p', text: 'Cedar Lane Pet Grooming (the demo company) has these temporary account balances after adjustments: Grooming revenue $8,900; expenses $4,890 in total (salaries $2,400, rent $1,500, supplies $550, insurance $200, depreciation $200, interest $40); dividends $600.' },
    {
      t: 'steps',
      steps: [
        { title: 'Close revenue', body: [{ t: 'entry', lines: [{ account: 'Service Revenue', debit: 8900 * K }, { account: 'Income Summary', credit: 8900 * K }] }] },
        { title: 'Close expenses', body: [{ t: 'entry', lines: [{ account: 'Income Summary', debit: 4890 * K }, { account: 'Each expense account (6 lines)', credit: 4890 * K }] }] },
        { title: 'Close Income Summary (net income $4,010)', body: [{ t: 'entry', lines: [{ account: 'Income Summary', debit: 4010 * K }, { account: 'Retained Earnings', credit: 4010 * K }] }] },
        { title: 'Close dividends', body: [{ t: 'entry', lines: [{ account: 'Retained Earnings', debit: 600 * K }, { account: 'Dividends', credit: 600 * K }] }, { t: 'p', text: 'Retained Earnings: $0 + $4,010 − $600 = $3,410. The post-closing trial balance totals $34,450.' }] },
      ],
    },
  ],
};

// ── Exercises ──────────────────────────────────────────────────────

const TEMP = [
  { id: 'temporary', label: 'Temporary (closed)' },
  { id: 'permanent', label: 'Permanent' },
];

function temporaryItems(seed: number): ClassifyItem[] {
  const r = rng(seed);
  const pool = SERVICE_CHART.accounts.filter((a) => a.subtype !== 'income_summary');
  return r.sample(pool, 10).map((a) => ({
    id: a.id,
    text: a.name,
    correct: a.isTemporary ? 'temporary' : 'permanent',
    explain: a.isTemporary ? 'It measures one period’s activity and is closed to Retained Earnings.' : 'It is a balance sheet account; its balance carries forward.',
  }));
}

interface AdjustedTb {
  company: string;
  date: string;
  lines: JournalLine[];
  table: Block;
}

/** A random but consistent adjusted trial balance for a service company. */
function adjustedTb(r: Rng): AdjustedTb {
  const debit = (id: string, a: number): JournalLine => ({ accountId: id, debit: a, credit: 0 });
  const credit = (id: string, a: number): JournalLine => ({ accountId: id, debit: 0, credit: a });
  const revenue = r.money(20000, 60000, 100);
  const interestRev = r.pick([0, r.money(50, 400, 10)]);
  const expenses: [string, number][] = [
    ['wages_expense', r.money(6000, 18000, 100)],
    ['rent_expense', r.money(3000, 9000, 100)],
    ['supplies_expense', r.money(300, 1500, 10)],
    ['insurance_expense', r.money(300, 1800, 10)],
    ['depreciation_expense', r.money(500, 3000, 50)],
    ['utilities_expense', r.money(400, 2000, 10)],
  ];
  const dividends = r.money(1000, 6000, 100);
  const accum = r.money(1000, 6000, 100);
  const equipment = accum + r.money(8000, 30000, 500);
  const ar = r.money(1000, 8000, 50);
  const supplies = r.money(100, 900, 10);
  const prepaid = r.money(200, 2400, 10);
  const ap = r.money(500, 4000, 50);
  const wagesPayable = r.money(200, 1500, 10);
  const unearned = r.money(0, 3000, 100);
  const notes = r.money(0, 15000, 1000);
  const stock = r.money(10000, 40000, 1000);
  const beginningRe = r.money(2000, 15000, 100);
  const totalExp = expenses.reduce((s, [, a]) => s + a, 0);
  // Cash is the plug so debits = credits; keep it positive by adding stock if needed.
  let credits = accum + ap + wagesPayable + unearned + notes + stock + beginningRe + revenue + interestRev;
  const otherDebits = equipment + ar + supplies + prepaid + totalExp + dividends;
  let cash = credits - otherDebits;
  let extraStock = 0;
  if (cash < 100000) {
    extraStock = Math.ceil((100000 - cash) / 100000) * 100000;
    cash += extraStock;
    credits += extraStock;
  }
  const lines: JournalLine[] = [
    debit('cash', cash), debit('accounts_receivable', ar), debit('supplies', supplies), debit('prepaid_insurance', prepaid), debit('equipment', equipment),
    credit('accum_dep_equipment', accum), credit('accounts_payable', ap), credit('wages_payable', wagesPayable),
    ...(unearned ? [credit('unearned_revenue', unearned)] : []), ...(notes ? [credit('notes_payable_lt', notes)] : []),
    credit('common_stock', stock + extraStock), credit('retained_earnings', beginningRe), debit('dividends', dividends),
    credit('service_revenue', revenue), ...(interestRev ? [credit('interest_revenue', interestRev)] : []),
    ...expenses.map(([id, a]) => debit(id, a)),
  ];
  const rows = lines.map((l) => [SERVICE_CHART.require(l.accountId).name, l.debit ? fmt(l.debit) : '', l.credit ? fmt(l.credit) : '']);
  const sum = (k: 'debit' | 'credit') => lines.reduce((s, l) => s + l[k], 0);
  rows.push(['**Totals**', `**${fmt(sum('debit'))}**`, `**${fmt(sum('credit'))}**`]);
  return { company: r.pick(COMPANIES), date: '2026-12-31', lines, table: { t: 'table', head: ['Account', 'Debit', 'Credit'], numeric: [1, 2], rows, caption: 'Adjusted trial balance, December 31' } };
}

function bookFrom(tb: AdjustedTb) {
  const book = new Book({ chart: SERVICE_CHART, fiscalYears: [makeFiscalYear('2026-01-01')] });
  book.postOrThrow({ date: tb.date, entryType: 'standard', lines: tb.lines } satisfies DraftEntry);
  return book;
}

export const M5_LESSONS: Lesson[] = [statementsLesson, closingLesson, worksheetLesson, workedLesson];

export const M5_EXERCISES: Exercise[] = [
  {
    id: 'm5.temporary',
    moduleId: 'm5',
    stage: 'guided',
    title: 'Temporary or permanent?',
    summary: 'Which accounts are closed at year end?',
    version: 1,
    build(seed) {
      return {
        intro: [{ t: 'p', text: 'Decide whether each account is closed at year end (temporary) or carries forward (permanent).' }],
        spec: { kind: 'classify', categories: TEMP, items: temporaryItems(seed) },
        hints: ['Income statement accounts and Dividends are temporary. Balance sheet accounts, including Retained Earnings, are permanent.'],
      };
    },
  },
  {
    id: 'm5.close-entries',
    moduleId: 'm5',
    stage: 'guided',
    title: 'Journalize the closing entries',
    summary: 'Four closing entries from an adjusted trial balance.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const tb = adjustedTb(r);
      const { entries } = buildClosingEntries(SERVICE_CHART, bookFrom(tb).entries, { date: tb.date });
      const prompts = [
        'Close the revenue accounts to Income Summary.',
        'Close the expense accounts to Income Summary.',
        'Close Income Summary to Retained Earnings.',
        'Close Dividends to Retained Earnings.',
      ];
      const tasks: JournalTask[] = entries.map((e, i) => ({ id: `c${i + 1}`, date: tb.date, prompt: prompts[i] as string, key: { lines: e.lines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit })) } }));
      return {
        intro: [{ t: 'p', text: `${tb.company}’s adjusted trial balance at year end:` }, tb.table],
        spec: { kind: 'journal', chartTemplate: 'service', entries: tasks },
        hints: ['Each revenue has a credit balance, so debit it to bring it to zero.', 'After the first two entries, the balance of Income Summary equals net income.', 'Dividends are closed straight to Retained Earnings, not through Income Summary.'],
      };
    },
  },
  {
    id: 'm5.classified',
    moduleId: 'm5',
    stage: 'guided',
    title: 'Classified balance sheet figures',
    summary: 'Current assets, current liabilities, working capital and the current ratio.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const tb = adjustedTb(r);
      const bs = balanceSheet(SERVICE_CHART, bookFrom(tb).entries, { asOf: tb.date });
      const ca = bs.currentAssets.total;
      const cl = bs.currentLiabilities.total;
      const questions: NumericQuestion[] = [
        { id: 'ca', label: 'Total current assets', answer: ca, mistakes: [{ value: bs.totalAssets, message: 'Leave out equipment; it is a non-current asset.' }] },
        { id: 'cl', label: 'Total current liabilities', answer: cl, mistakes: [{ value: bs.totalLiabilities, message: 'Long-term notes are not current liabilities.' }] },
        { id: 'wc', label: 'Working capital', answer: ca - cl },
        { id: 'cr', label: 'Current ratio (to 2 decimals)', answer: Math.round((ca / cl) * 100) / 100, tolerance: 0.011, isMoney: false },
      ];
      return {
        intro: [{ t: 'p', text: `From ${tb.company}’s adjusted trial balance (notes payable are long-term):` }, tb.table],
        spec: { kind: 'numeric', questions },
        hints: ['Current assets here: cash, receivables, supplies and prepaid insurance.', 'Current liabilities: accounts payable, wages payable and unearned revenue.'],
      };
    },
  },
  {
    id: 'm5.case.closing',
    moduleId: 'm5',
    stage: 'case',
    title: 'Case: after the close',
    summary: 'Net income, retained earnings and the post-closing trial balance.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x27d4eb2d);
      const tb = adjustedTb(r);
      const book = bookFrom(tb);
      const bs = balanceSheet(SERVICE_CHART, book.entries, { asOf: tb.date });
      const closing = buildClosingEntries(SERVICE_CHART, book.entries, { date: tb.date });
      const beginning = tb.lines.find((l) => l.accountId === 'retained_earnings')!.credit;
      const postClosingDebits = tb.lines.filter((l) => SERVICE_CHART.require(l.accountId).type === 'asset' && l.debit > 0).reduce((s, l) => s + l.debit, 0);
      return {
        intro: [{ t: 'p', text: `${tb.company} is closing its books for the year.` }, tb.table],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'ni', label: 'Net income for the year', answer: closing.netIncome, mistakes: [{ value: closing.netIncome - closing.dividends, message: 'Dividends are not an expense.' }] },
            { id: 'is', label: 'Amount of the entry that closes Income Summary', answer: Math.abs(closing.netIncome) },
            { id: 're', label: 'Retained Earnings after closing', answer: bs.retainedEarnings, mistakes: [{ value: beginning + closing.netIncome, message: 'Dividends must also be closed to Retained Earnings.' }] },
            { id: 'pc', label: 'Post-closing trial balance: total debits', answer: postClosingDebits, explain: 'Only asset accounts have debit balances after closing (accumulated depreciation is a credit).' },
          ],
        },
        hints: [],
      };
    },
  },
];
