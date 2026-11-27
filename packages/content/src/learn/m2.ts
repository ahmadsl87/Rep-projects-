/** Module 2: Basic financial statements. Original text and examples. */
import { formatMoney } from '@ledgerlab/engine';
import type { ClassifyItem, NumericQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import { COMPANIES } from './transactions';
import type { Block, Exercise, Lesson } from './types';

const fmt = (m: number) => formatMoney(m, { symbol: true });

const statementsLesson: Lesson = {
  id: 'm2.statements',
  moduleId: 'm2',
  kind: 'concept',
  title: 'The four financial statements',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'Financial statements summarize a business’s activities for outside users. Each answers a different question.' },
    {
      t: 'table',
      head: ['Statement', 'Question it answers', 'Covers'],
      rows: [
        ['Balance sheet (statement of financial position)', 'What does the business own and owe, and what is the owners’ claim?', 'One moment in time ("as of December 31")'],
        ['Income statement', 'Did the business earn a profit? Revenues − expenses = net income (or net loss).', 'A period ("for the year ended December 31")'],
        ['Statement of retained earnings', 'How much of the profit stayed in the business after dividends?', 'A period'],
        ['Statement of cash flows', 'Where did cash come from and where did it go?', 'A period'],
      ],
    },
    { t: 'h', text: 'The statement of cash flows has three sections' },
    {
      t: 'list',
      items: [
        '**Operating activities**: cash from customers, cash paid for wages, rent, supplies, interest and taxes.',
        '**Investing activities**: buying and selling long-term assets such as equipment, buildings and investments.',
        '**Financing activities**: cash from owners (issuing stock), borrowing and repaying loans, paying dividends.',
      ],
    },
    {
      t: 'callout',
      tone: 'warn',
      title: 'Profit is not cash',
      text: 'A business can earn revenue without receiving cash yet (sales on account) and incur expenses it has not paid yet. That is why net income and the change in cash are usually different numbers.',
    },
    { t: 'h', text: 'Headings' },
    { t: 'p', text: 'Every statement has a three-line heading: the company name, the statement name, and the date or period. A balance sheet says “December 31, 2026”; the other statements say “For the year ended December 31, 2026”.' },
  ],
};

const linksLesson: Lesson = {
  id: 'm2.links',
  moduleId: 'm2',
  kind: 'concept',
  title: 'How the statements fit together',
  minutes: 8,
  blocks: [
    { t: 'p', text: 'The statements are prepared in order because each one feeds the next. Accountants say they **articulate**.' },
    {
      t: 'list',
      ordered: true,
      items: [
        'The **income statement** gives net income.',
        'The **statement of retained earnings** starts with beginning retained earnings, adds net income and subtracts dividends to give ending retained earnings.',
        'Ending retained earnings appears in stockholders’ equity on the **balance sheet**, which must balance: assets = liabilities + equity.',
        'The **statement of cash flows** explains the change in cash; its ending cash equals cash on the balance sheet.',
      ],
    },
    {
      t: 'callout',
      tone: 'key',
      title: 'Two formulas to remember',
      text: '**Ending retained earnings = beginning retained earnings + net income − dividends**. **Stockholders’ equity = contributed capital (e.g. common stock) + retained earnings.**',
    },
    { t: 'callout', tone: 'tip', text: 'Dividends never appear on the income statement. They are a distribution of profit to owners, not a cost of earning revenue.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm2.worked',
  moduleId: 'm2',
  kind: 'worked_example',
  title: 'Worked example: preparing the statements',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Pinecrest Plant Care had these balances at June 30, 2026 (its first month). Beginning retained earnings were $0.' },
    {
      t: 'table',
      head: ['Account', 'Balance'],
      numeric: [1],
      rows: [
        ['Cash', '$6,300'], ['Accounts receivable', '$1,100'], ['Supplies', '$400'], ['Equipment', '$4,000'],
        ['Accounts payable', '$900'], ['Common stock', '$10,000'], ['Dividends', '$300'],
        ['Service revenue', '$4,200'], ['Wages expense', '$1,800'], ['Rent expense', '$800'],
      ],
    },
    {
      t: 'steps',
      steps: [
        { title: 'Step 1: income statement', body: [{ t: 'table', head: ['', 'Amount'], numeric: [1], rows: [['Service revenue', '$4,200'], ['Wages expense', '($1,800)'], ['Rent expense', '($800)'], ['**Net income**', '**$1,600**']] }, { t: 'p', text: 'Only revenues and expenses. Dividends are left out.' }] },
        { title: 'Step 2: statement of retained earnings', body: [{ t: 'table', head: ['', 'Amount'], numeric: [1], rows: [['Retained earnings, June 1', '$0'], ['Add: net income', '$1,600'], ['Less: dividends', '($300)'], ['**Retained earnings, June 30**', '**$1,300**']] }] },
        {
          title: 'Step 3: balance sheet',
          body: [
            { t: 'table', head: ['', 'Amount'], numeric: [1], rows: [['Cash + receivable + supplies + equipment', '$11,800'], ['Accounts payable', '$900'], ['Common stock', '$10,000'], ['Retained earnings (from step 2)', '$1,300'], ['**Liabilities + equity**', '**$11,800**']] },
            { t: 'p', text: 'Total assets $11,800 = liabilities $900 + equity $11,300. It balances.' },
          ],
        },
      ],
    },
  ],
};

// ── Exercises ──────────────────────────────────────────────────────

const STATEMENTS = [
  { id: 'bs', label: 'Balance sheet' },
  { id: 'is', label: 'Income statement' },
  { id: 're', label: 'Statement of retained earnings' },
  { id: 'cf', label: 'Statement of cash flows only' },
];

const ITEM_POOL: ClassifyItem[] = [
  { id: 'i1', text: 'Accounts receivable', correct: 'bs', explain: 'An asset: amounts customers owe.' },
  { id: 'i2', text: 'Rent expense', correct: 'is' },
  { id: 'i3', text: 'Dividends declared', correct: 're', explain: 'Dividends reduce retained earnings; they are not an expense.' },
  { id: 'i4', text: 'Notes payable', correct: 'bs', explain: 'A liability.' },
  { id: 'i5', text: 'Service revenue', correct: 'is' },
  { id: 'i6', text: 'Cash paid to buy equipment', correct: 'cf', explain: 'An investing cash outflow; the equipment itself is on the balance sheet.' },
  { id: 'i7', text: 'Common stock', correct: 'bs', explain: 'Contributed capital in stockholders’ equity.' },
  { id: 'i8', text: 'Supplies on hand', correct: 'bs' },
  { id: 'i9', text: 'Wages expense', correct: 'is' },
  { id: 'i10', text: 'Cash received from borrowing', correct: 'cf', explain: 'A financing cash inflow.' },
  { id: 'i11', text: 'Beginning retained earnings', correct: 're' },
  { id: 'i12', text: 'Unearned revenue', correct: 'bs', explain: 'A liability: the service is still owed to the customer.' },
  { id: 'i13', text: 'Utilities expense', correct: 'is' },
  { id: 'i14', text: 'Cash collected from customers', correct: 'cf', explain: 'An operating cash inflow.' },
];

const ACTIVITIES = [
  { id: 'op', label: 'Operating' },
  { id: 'inv', label: 'Investing' },
  { id: 'fin', label: 'Financing' },
];

const CASH_POOL: ClassifyItem[] = [
  { id: 'f1', text: 'Received cash from customers for services', correct: 'op' },
  { id: 'f2', text: 'Paid employees’ wages', correct: 'op' },
  { id: 'f3', text: 'Bought a delivery van for cash', correct: 'inv' },
  { id: 'f4', text: 'Issued common stock for cash', correct: 'fin' },
  { id: 'f5', text: 'Paid a cash dividend', correct: 'fin', explain: 'Dividends are a payment to owners, so they are financing.' },
  { id: 'f6', text: 'Repaid the principal of a bank loan', correct: 'fin' },
  { id: 'f7', text: 'Sold old equipment for cash', correct: 'inv' },
  { id: 'f8', text: 'Paid suppliers for supplies', correct: 'op' },
  { id: 'f9', text: 'Borrowed money on a five-year note', correct: 'fin' },
  { id: 'f10', text: 'Paid this month’s rent', correct: 'op' },
  { id: 'f11', text: 'Bought land to build a new branch', correct: 'inv' },
];

interface Dataset {
  company: string;
  revenue: number;
  expenses: { name: string; amount: number }[];
  dividends: number;
  beginningRe: number;
  commonStock: number;
  liabilities: { name: string; amount: number }[];
  assets: { name: string; amount: number }[];
}

/** A consistent set of balances: cash is the plug, so assets = liabilities + equity. */
function dataset(r: Rng): Dataset {
  const revenue = r.money(6000, 18000, 100);
  const expenses = [
    { name: 'Wages expense', amount: r.money(1500, 5000, 100) },
    { name: 'Rent expense', amount: r.money(800, 2500, 100) },
    { name: 'Utilities expense', amount: r.money(150, 600, 10) },
    { name: 'Supplies expense', amount: r.money(200, 900, 10) },
  ];
  const dividends = r.money(300, 1500, 100);
  const beginningRe = r.money(1000, 9000, 100);
  let commonStock = r.money(10000, 30000, 1000);
  const liabilities = [
    { name: 'Accounts payable', amount: r.money(500, 3000, 50) },
    { name: 'Notes payable', amount: r.money(2000, 10000, 500) },
  ];
  const netIncome = revenue - expenses.reduce((s, e) => s + e.amount, 0);
  const equity = commonStock + beginningRe + netIncome - dividends;
  const totalLiab = liabilities.reduce((s, l) => s + l.amount, 0);
  const others = [
    { name: 'Accounts receivable', amount: r.money(800, 4000, 50) },
    { name: 'Supplies', amount: r.money(200, 900, 10) },
    { name: 'Equipment', amount: r.money(4000, 12000, 500) },
  ];
  let cash = totalLiab + equity - others.reduce((s, a) => s + a.amount, 0);
  // Keep cash at least $1,000: owners contributed more stock (in whole $1,000s).
  if (cash < 100000) {
    const extra = Math.ceil((100000 - cash) / 100000) * 100000;
    commonStock += extra;
    cash += extra;
  }
  const assets = [{ name: 'Cash', amount: cash }, ...others];
  return { company: r.pick(COMPANIES), revenue, expenses, dividends, beginningRe, commonStock, liabilities, assets };
}

const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);

function balancesTable(d: Dataset, r: Rng): Block {
  const rows: [string, number][] = [
    ...d.assets.map((a) => [a.name, a.amount] as [string, number]),
    ...d.liabilities.map((l) => [l.name, l.amount] as [string, number]),
    ['Common stock', d.commonStock],
    ['Retained earnings, beginning of month', d.beginningRe],
    ['Dividends', d.dividends],
    ['Service revenue', d.revenue],
    ...d.expenses.map((e) => [e.name, e.amount] as [string, number]),
  ];
  return { t: 'table', head: ['Account', 'Balance'], numeric: [1], rows: r.shuffle(rows).map(([n, a]) => [n, fmt(a)]) };
}

function statementQuestions(d: Dataset): NumericQuestion[] {
  const ni = d.revenue - sum(d.expenses);
  const endRe = d.beginningRe + ni - d.dividends;
  const ta = sum(d.assets);
  return [
    { id: 'ni', label: 'Net income', answer: ni, mistakes: [{ value: ni - d.dividends, message: 'Dividends are not an expense, so they do not reduce net income.' }], explain: `Revenue ${fmt(d.revenue)} − expenses ${fmt(sum(d.expenses))}.` },
    {
      id: 'endre',
      label: 'Ending retained earnings',
      answer: endRe,
      mistakes: [
        { value: ni - d.dividends, message: 'Start from the beginning balance of retained earnings.' },
        { value: d.beginningRe + ni, message: 'Subtract the dividends.' },
      ],
      explain: `${fmt(d.beginningRe)} + ${fmt(ni)} − ${fmt(d.dividends)}.`,
    },
    { id: 'ta', label: 'Total assets', answer: ta },
    { id: 'tle', label: 'Total liabilities and stockholders’ equity', answer: sum(d.liabilities) + d.commonStock + endRe, mistakes: [{ value: sum(d.liabilities) + d.commonStock + d.beginningRe, message: 'Use ending retained earnings, not the beginning balance.' }], explain: 'It must equal total assets.' },
  ];
}

export const M2_LESSONS: Lesson[] = [statementsLesson, linksLesson, workedLesson];

export const M2_EXERCISES: Exercise[] = [
  {
    id: 'm2.where',
    moduleId: 'm2',
    stage: 'guided',
    title: 'Which statement?',
    summary: 'Decide where each item is reported.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return {
        intro: [{ t: 'p', text: 'Choose the statement where each item is reported. Use “Statement of cash flows only” for cash movements.' }],
        spec: { kind: 'classify', categories: STATEMENTS, items: r.sample(ITEM_POOL, 8) },
        hints: ['Assets, liabilities and stock are positions at a date: balance sheet.', 'Revenues and expenses measure performance: income statement.', 'Dividends and beginning retained earnings: statement of retained earnings.'],
      };
    },
  },
  {
    id: 'm2.cashflows',
    moduleId: 'm2',
    stage: 'guided',
    title: 'Classify cash flows',
    summary: 'Operating, investing or financing?',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return {
        intro: [{ t: 'p', text: 'Classify each cash flow on the statement of cash flows.' }],
        spec: { kind: 'classify', categories: ACTIVITIES, items: r.sample(CASH_POOL, 7) },
        hints: ['Day-to-day running of the business: operating.', 'Buying or selling long-term assets: investing.', 'Money from or to owners and lenders: financing.'],
      };
    },
  },
  {
    id: 'm2.build',
    moduleId: 'm2',
    stage: 'guided',
    title: 'Prepare the key totals',
    summary: 'From a list of balances, compute net income, retained earnings and the balance sheet totals.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const d = dataset(r);
      return {
        intro: [{ t: 'p', text: `Balances for **${d.company}** at the end of the month, in no particular order:` }, balancesTable(d, r)],
        spec: { kind: 'numeric', questions: statementQuestions(d) },
        hints: ['Net income uses only revenues and expenses.', 'Ending retained earnings = beginning + net income − dividends.', 'Total liabilities and equity = liabilities + common stock + ending retained earnings; it should equal total assets.'],
      };
    },
  },
  {
    id: 'm2.case.missing',
    moduleId: 'm2',
    stage: 'case',
    title: 'Case: find the missing amounts',
    summary: 'Use the links between the statements to solve for unknowns.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const d = dataset(r);
      const ni = d.revenue - sum(d.expenses);
      const endRe = d.beginningRe + ni - d.dividends;
      const ta = sum(d.assets);
      const tl = sum(d.liabilities);
      return {
        intro: [
          { t: 'p', text: `${d.company} reports the following for the month:` },
          {
            t: 'list',
            items: [
              `Revenues ${fmt(d.revenue)}; expenses ${fmt(sum(d.expenses))}.`,
              `Retained earnings: beginning ${fmt(d.beginningRe)}, ending ${fmt(endRe)}.`,
              `Total assets at month end ${fmt(ta)}; common stock ${fmt(d.commonStock)}.`,
            ],
          },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'ni', label: 'Net income', answer: ni },
            { id: 'div', label: 'Dividends declared during the month', answer: d.dividends, explain: 'Beginning RE + net income − ending RE.', mistakes: [{ value: -d.dividends, message: 'Dividends are a positive amount that reduces retained earnings.' }] },
            { id: 'eq', label: 'Total stockholders’ equity at month end', answer: d.commonStock + endRe },
            { id: 'tl', label: 'Total liabilities at month end', answer: tl, explain: 'Assets − equity.' },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm2.case.statements',
    moduleId: 'm2',
    stage: 'case',
    title: 'Case: statements from balances',
    summary: 'A new set of balances; no hints.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x5bd1e995);
      const d = dataset(r);
      return {
        intro: [{ t: 'p', text: `Balances for **${d.company}** at month end:` }, balancesTable(d, r)],
        spec: { kind: 'numeric', questions: [...statementQuestions(d), { id: 'tl', label: 'Total liabilities', answer: sum(d.liabilities) }] },
        hints: [],
      };
    },
  },
];

/** Exposed for tests. */
export const M2_TEST_HOOKS = { dataset };
