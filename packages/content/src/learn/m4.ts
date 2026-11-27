/** Module 4: Accruals and deferrals (adjusting entries). Original text and examples. */
import { accruedExpense, accruedInterest, formatMoney, prepaidExpired, straightLineDepreciation, suppliesUsed, unearnedEarned } from '@ledgerlab/engine';
import type { ClassifyItem, KeyLine, NumericQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import { COMPANIES, equationEffect } from './transactions';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m).replace(/\.00$/, '');

const whyLesson: Lesson = {
  id: 'm4.why',
  moduleId: 'm4',
  kind: 'concept',
  title: 'Why adjusting entries are needed',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Under **accrual accounting**, revenue is recorded when it is earned and expenses when they are incurred to earn it, regardless of when cash moves. The **cash basis** records only cash receipts and payments; it is simpler but can make one month look rich and the next poor.' },
    { t: 'p', text: 'Most transactions are recorded when a document arrives: an invoice, a bill, a payroll. But some economic events happen quietly, day by day: insurance expires, equipment wears out, interest builds up, employees earn wages that will be paid next week. At the end of each period, **adjusting entries** bring the accounts up to date.' },
    {
      t: 'table',
      head: ['Type', 'What happened', 'Typical entry'],
      rows: [
        ['Prepaid expense (deferral)', 'Paid in advance; part has now been used', 'Dr Expense, Cr Prepaid asset'],
        ['Depreciation (deferral)', 'Part of a long-term asset’s cost has been used', 'Dr Depreciation Expense, Cr Accumulated Depreciation'],
        ['Unearned revenue (deferral)', 'Received in advance; part has now been earned', 'Dr Unearned Revenue, Cr Revenue'],
        ['Accrued expense', 'Cost incurred but not yet paid or recorded', 'Dr Expense, Cr Payable'],
        ['Accrued revenue', 'Revenue earned but not yet billed or recorded', 'Dr Receivable, Cr Revenue'],
      ],
    },
    {
      t: 'callout',
      tone: 'key',
      title: 'Three things every adjusting entry has in common',
      text: 'It is dated the **last day of the period**. It affects **one income statement account and one balance sheet account**. It **never involves Cash** (cash moved earlier, or will move later). LedgerLab warns you if an adjusting entry touches Cash.',
    },
  ],
};

const deferralsLesson: Lesson = {
  id: 'm4.deferrals',
  moduleId: 'm4',
  kind: 'concept',
  title: 'Deferrals: prepaids, supplies, depreciation and unearned revenue',
  minutes: 14,
  blocks: [
    { t: 'h', text: 'Prepaid expenses' },
    { t: 'p', text: 'A 12-month insurance policy bought for $2,400 on March 1 is an asset (Prepaid Insurance). By March 31, one month has expired: **$2,400 × 1/12 = $200** becomes Insurance Expense.' },
    { t: 'entry', date: 'Mar 31', lines: [{ account: 'Insurance Expense', debit: 200 * K }, { account: 'Prepaid Insurance', credit: 200 * K }], memo: 'One month of insurance expired.' },
    { t: 'h', text: 'Supplies' },
    { t: 'p', text: 'Nobody records each sheet of paper used. Instead, count what is left: **supplies used = balance in the account − supplies on hand**. If the account shows $900 and $350 is on hand, $550 was used.' },
    { t: 'h', text: 'Depreciation' },
    { t: 'p', text: 'Equipment helps earn revenue for years, so its cost is spread over its useful life. With the **straight-line** method: (cost − salvage value) ÷ useful life. The credit goes to **Accumulated Depreciation**, a contra-asset account, so the balance sheet still shows the original cost:' },
    { t: 'table', head: ['', 'Amount'], numeric: [1], rows: [['Equipment (cost)', '$12,000'], ['Less: accumulated depreciation', '($200)'], ['**Book value**', '**$11,800**']] },
    { t: 'callout', tone: 'tip', text: 'Book value is not market value. It is simply the cost not yet depreciated.' },
    { t: 'h', text: 'Unearned revenue' },
    { t: 'p', text: 'When a customer pays in advance, the company owes the service: a liability. As it delivers, the liability shrinks and revenue is earned. If $3,000 was received for three months of service, each month **$1,000** moves from Unearned Revenue to revenue.' },
    { t: 'entry', date: 'Month end', lines: [{ account: 'Unearned Service Revenue', debit: 1000 * K }, { account: 'Service Revenue', credit: 1000 * K }] },
  ],
};

const accrualsLesson: Lesson = {
  id: 'm4.accruals',
  moduleId: 'm4',
  kind: 'concept',
  title: 'Accruals: expenses and revenues not yet recorded',
  minutes: 12,
  blocks: [
    { t: 'h', text: 'Accrued expenses' },
    { t: 'p', text: 'Employees paid every second Friday may have worked four days since the last payday when the month ends. Those wages belong to this month: record them as an expense and a liability.' },
    { t: 'entry', date: 'Month end', lines: [{ account: 'Salaries and Wages Expense', debit: 640 * K }, { account: 'Salaries and Wages Payable', credit: 640 * K }], memo: '4 days × $160 per day.' },
    { t: 'p', text: 'On the next payday, the payment covers both the accrued wages (reduce the payable) and the new month’s wages (expense).' },
    { t: 'h', text: 'Accrued interest' },
    { t: 'callout', tone: 'key', title: 'Interest = principal × annual rate × time', text: 'Time is a fraction of a year: months ÷ 12, or days ÷ 360 (a common business convention; some lenders use 365). A $10,000, 6% note for one month: $10,000 × 6% × 1/12 = **$50**.' },
    { t: 'h', text: 'Accrued revenue' },
    { t: 'p', text: 'Work completed in the last days of the month but not yet billed is still this month’s revenue: debit Accounts Receivable, credit Service Revenue. Interest earned on a note receivable works the same way (Interest Receivable, Interest Revenue).' },
    { t: 'h', text: 'What if an adjustment is forgotten?' },
    {
      t: 'table',
      head: ['Adjustment omitted', 'Net income', 'Assets', 'Liabilities'],
      rows: [
        ['Insurance expired', 'Overstated', 'Overstated', 'No effect'],
        ['Depreciation', 'Overstated', 'Overstated', 'No effect'],
        ['Unearned revenue earned', 'Understated', 'No effect', 'Overstated'],
        ['Accrued wages', 'Overstated', 'No effect', 'Understated'],
        ['Accrued revenue', 'Understated', 'Understated', 'No effect'],
      ],
    },
  ],
};

const workedLesson: Lesson = {
  id: 'm4.worked',
  moduleId: 'm4',
  kind: 'worked_example',
  title: 'Worked example: month-end adjustments',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Saffron Yoga Studio prepares monthly statements. On June 30 it reviews its accounts.' },
    {
      t: 'steps',
      steps: [
        { title: 'Prepaid rent: $4,500 paid June 1 for three months', body: [{ t: 'p', text: '$4,500 × 1 ÷ 3 = $1,500 used in June.' }, { t: 'entry', lines: [{ account: 'Rent Expense', debit: 1500 * K }, { account: 'Prepaid Rent', credit: 1500 * K }] }] },
        { title: 'Supplies: balance $620, count shows $180 on hand', body: [{ t: 'p', text: '$620 − $180 = $440 used.' }, { t: 'entry', lines: [{ account: 'Supplies Expense', debit: 440 * K }, { account: 'Supplies', credit: 440 * K }] }] },
        { title: 'Mats and sound system: cost $7,400, salvage $200, life 4 years', body: [{ t: 'p', text: '($7,400 − $200) ÷ 48 months = $150 per month.' }, { t: 'entry', lines: [{ account: 'Depreciation Expense', debit: 150 * K }, { account: 'Accumulated Depreciation, Equipment', credit: 150 * K }] }] },
        { title: '10-class passes sold for $2,000; 30% of the classes have been taken', body: [{ t: 'p', text: '$2,000 × 30% = $600 earned.' }, { t: 'entry', lines: [{ account: 'Unearned Service Revenue', debit: 600 * K }, { account: 'Service Revenue', credit: 600 * K }] }] },
        { title: 'Instructors earned $900 since their last pay', body: [{ t: 'entry', lines: [{ account: 'Salaries and Wages Expense', debit: 900 * K }, { account: 'Salaries and Wages Payable', credit: 900 * K }] }] },
        {
          title: 'Effect on June net income',
          body: [
            { t: 'table', head: ['Adjustment', 'Effect on net income'], numeric: [1], rows: [['Rent', '($1,500)'], ['Supplies', '($440)'], ['Depreciation', '($150)'], ['Unearned revenue earned', '$600'], ['Accrued wages', '($900)'], ['**Total**', '**($2,390)**']] },
            { t: 'p', text: 'Without these entries, June’s profit would have been overstated by $2,390, and the balance sheet would have been wrong too.' },
          ],
        },
      ],
    },
    { t: 'callout', tone: 'tip', text: 'In LedgerLab, **Journal → Adjusting entries** calculates each of these amounts for you and shows the entry before you post it.' },
  ],
};

// ── Adjustment templates (service chart) ───────────────────────────

interface Adj {
  id: string;
  text: string;
  lines: KeyLine[];
  question?: NumericQuestion;
}

const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });

const ADJ: Record<string, (r: Rng) => Adj> = {
  insurance: (r) => {
    const term = r.pick([6, 12, 24]);
    const cost = term * r.money(40, 300, 5);
    const used = r.pick([1, 2, 3]);
    const c = prepaidExpired({ cost, totalMonths: term, monthsUsed: used });
    return {
      id: 'insurance',
      text: `A ${term}-month insurance policy was bought for ${$(cost)} at the start of coverage; ${used} month${used > 1 ? 's have' : ' has'} now passed and nothing has been recorded since.`,
      lines: [dr('insurance_expense', c.amount, 'The expired coverage is this period’s expense.'), cr('prepaid_insurance', c.amount, 'The unexpired asset decreases.')],
      question: { id: 'insurance', label: 'Insurance expired', answer: c.amount, mistakes: [{ value: cost, message: 'Only the expired part is an expense; the rest is still an asset.' }], explain: c.formula },
    };
  },
  rent: (r) => {
    const months = r.pick([3, 6]);
    const cost = months * r.money(500, 2000, 50);
    const c = prepaidExpired({ cost, totalMonths: months, monthsUsed: 1 });
    return {
      id: 'rent',
      text: `Rent of ${$(cost)} was paid in advance for ${months} months at the start of this month.`,
      lines: [dr('rent_expense', c.amount, 'One month of the prepaid rent has been used.'), cr('prepaid_rent', c.amount, 'Prepaid Rent decreases by the month used.')],
      question: { id: 'rent', label: 'Rent expense for the month', answer: c.amount, explain: c.formula },
    };
  },
  supplies: (r) => {
    const balance = r.money(400, 2000, 10);
    const onHand = r.money(50, Math.floor(balance / 200), 5);
    const c = suppliesUsed({ balance, onHand });
    return {
      id: 'supplies',
      text: `The Supplies account shows ${$(balance)}; a count at month end finds ${$(onHand)} still on hand.`,
      lines: [dr('supplies_expense', c.amount, 'Supplies used are an expense.'), cr('supplies', c.amount, 'Only the supplies on hand remain an asset.')],
      question: { id: 'supplies', label: 'Supplies expense', answer: c.amount, mistakes: [{ value: onHand, message: 'That is what is left. The expense is what was used: balance − on hand.' }], explain: c.formula },
    };
  },
  depreciation: (r) => {
    const life = r.pick([3, 4, 5, 8]);
    const salvage = r.money(0, 3000, 500);
    const perMonth = r.money(50, 500, 10);
    const cost = salvage + perMonth * life * 12;
    const c = straightLineDepreciation({ cost, salvage, lifeMonths: life * 12, months: 1 });
    return {
      id: 'depreciation',
      text: `Equipment cost ${$(cost)}, with a salvage value of ${$(salvage)} and a useful life of ${life} years. Record one month of straight-line depreciation.`,
      lines: [
        dr('depreciation_expense', c.amount, 'Part of the equipment’s cost is used up this month.'),
        cr('accum_dep_equipment', c.amount, 'Credit the contra account, not Equipment, so the original cost stays on the books.'),
      ],
      question: {
        id: 'depreciation',
        label: 'Depreciation for one month',
        answer: c.amount,
        mistakes: [{ value: c.amount * 12, message: 'That is a full year. Divide by 12 for one month.' }, { value: Math.round(cost / (life * 12)), message: 'Subtract the salvage value before dividing.' }],
        explain: c.formula,
      },
    };
  },
  unearned: (r) => {
    const units = r.pick([3, 4, 6, 10]);
    const received = units * r.money(100, 800, 25);
    const delivered = r.int(1, Math.max(1, units - 1));
    const c = unearnedEarned({ received, totalUnits: units, unitsDelivered: delivered });
    const unit = units === 10 ? 'sessions' : 'months';
    return {
      id: 'unearned',
      text: `A customer paid ${$(received)} in advance for ${units} ${unit} of service; ${delivered} ${unit} have now been delivered.`,
      lines: [dr('unearned_revenue', c.amount, 'The obligation to the customer decreases as the service is delivered.'), cr('service_revenue', c.amount, 'The delivered part is now earned.')],
      question: { id: 'unearned', label: 'Revenue earned from the advance payment', answer: c.amount, explain: c.formula },
    };
  },
  wages: (r) => {
    const rate = r.money(80, 400, 10);
    const days = r.int(2, 8);
    const c = accruedExpense({ dailyRate: rate, days });
    return {
      id: 'wages',
      text: `Employees earn ${$(rate)} per day in total and have worked ${days} days since the last payday. They will be paid next month.`,
      lines: [dr('wages_expense', c.amount, 'The work was done this period, so the cost belongs to this period.'), cr('wages_payable', c.amount, 'The company owes the employees: a liability.')],
      question: { id: 'wages', label: 'Accrued wages', answer: c.amount, explain: c.formula },
    };
  },
  interest: (r) => {
    const principal = r.money(5000, 30000, 1000);
    const bp = r.pick([500, 600, 800, 900, 1200]);
    const months = r.pick([1, 2, 3]);
    const c = accruedInterest({ principal, annualRateBp: bp, months });
    return {
      id: 'interest',
      text: `A ${$(principal)}, ${bp / 100}% note payable has been outstanding for ${months} month${months > 1 ? 's' : ''}; no interest has been paid or recorded.`,
      lines: [dr('interest_expense', c.amount, 'Interest builds up with time and is a cost of borrowing.'), cr('interest_payable', c.amount, 'It will be paid later: a liability.')],
      question: {
        id: 'interest',
        label: 'Accrued interest',
        answer: c.amount,
        mistakes: [{ value: Math.round((principal * bp) / 10000), message: 'That is a full year of interest. Multiply by months ÷ 12.' }],
        explain: c.formula,
      },
    };
  },
  accrued_revenue: (r) => {
    const amount = r.money(300, 4000, 50);
    return {
      id: 'accrued_revenue',
      text: `Services worth ${$(amount)} were performed in the last days of the month but will not be billed until next month.`,
      lines: [dr('accounts_receivable', amount, 'The customer owes for work already done.'), cr('service_revenue', amount, 'Revenue is earned when the work is done.')],
    };
  },
  interest_revenue: (r) => {
    const principal = r.money(2000, 20000, 1000);
    const bp = r.pick([600, 900, 1200]);
    const c = accruedInterest({ principal, annualRateBp: bp, months: 1 });
    return {
      id: 'interest_revenue',
      text: `The company holds a ${$(principal)}, ${bp / 100}% note receivable from a customer. One month of interest has been earned but not received.`,
      lines: [dr('interest_receivable', c.amount, 'The customer owes the interest earned so far.'), cr('interest_revenue', c.amount, 'Interest earned this month is revenue.')],
    };
  },
};

const ADJ_IDS = Object.keys(ADJ);
const CALC_IDS = ['insurance', 'rent', 'supplies', 'depreciation', 'unearned', 'wages', 'interest'];

function adjustmentTasks(seed: number, n: number): { company: string; tasks: JournalTask[]; adjs: Adj[] } {
  const r = rng(seed);
  const company = r.pick(COMPANIES);
  const month = r.int(1, 12);
  const last = new Date(Date.UTC(2026, month, 0)).getUTCDate();
  const date = `2026-${String(month).padStart(2, '0')}-${last}`;
  const adjs = r.sample(ADJ_IDS, n).map((id) => (ADJ[id] as (x: Rng) => Adj)(r));
  return { company, adjs, tasks: adjs.map((a, i) => ({ id: `a${i + 1}`, date, prompt: a.text, key: { lines: a.lines } })) };
}

const TYPES = [
  { id: 'prepaid', label: 'Prepaid expense' },
  { id: 'unearned', label: 'Unearned revenue' },
  { id: 'accrued_exp', label: 'Accrued expense' },
  { id: 'accrued_rev', label: 'Accrued revenue' },
  { id: 'depreciation', label: 'Depreciation' },
];

const TYPE_POOL: ClassifyItem[] = [
  { id: 'y1', text: 'A six-month advertising contract paid in full last month; one month has run.', correct: 'prepaid' },
  { id: 'y2', text: 'Delivery vans lose part of their usefulness every month.', correct: 'depreciation' },
  { id: 'y3', text: 'A gym collected annual memberships in January; it is now March.', correct: 'unearned', explain: 'The gym owes the members the remaining months: a liability that is earned over time.' },
  { id: 'y4', text: 'Interest has built up on a bank loan since the last payment.', correct: 'accrued_exp' },
  { id: 'y5', text: 'A consultant finished a project on the 30th; the invoice goes out next week.', correct: 'accrued_rev' },
  { id: 'y6', text: 'Office supplies bought earlier were partly used during the month.', correct: 'prepaid', explain: 'Supplies are a prepaid item: bought before they are used.' },
  { id: 'y7', text: 'Employees worked the last three days of the month; payday is the 5th of next month.', correct: 'accrued_exp' },
  { id: 'y8', text: 'A note receivable from a customer has earned interest that will be collected at maturity.', correct: 'accrued_rev' },
  { id: 'y9', text: 'A landscaper was paid in advance for a season of lawn care and has done the first month.', correct: 'unearned' },
  { id: 'y10', text: 'The electricity used this month will be billed next month.', correct: 'accrued_exp' },
  { id: 'y11', text: 'A computer bought two years ago continues to be used in the business.', correct: 'depreciation' },
  { id: 'y12', text: 'A one-year insurance policy was paid on the first day of the quarter.', correct: 'prepaid' },
];

const EFFECTS = [
  { id: 'over', label: 'Overstated' },
  { id: 'under', label: 'Understated' },
  { id: 'none', label: 'No effect' },
];

/** If the adjustment is forgotten, each element is misstated by the opposite of the adjustment's effect. */
function omittedEffectItems(adj: Adj, idx: number): ClassifyItem[] {
  const e = equationEffect(adj.lines);
  const sign = (n: number) => (n > 0 ? 'under' : n < 0 ? 'over' : 'none');
  const name = adj.text.split('.')[0];
  return [
    { id: `o${idx}-ni`, text: `Forgot: “${name}.” → Net income`, correct: sign(e.equity), explain: e.equity === 0 ? 'Only balance sheet accounts are involved.' : `The adjustment ${e.equity > 0 ? 'increases' : 'decreases'} net income by ${$(Math.abs(e.equity))}.` },
    { id: `o${idx}-a`, text: `Forgot: “${name}.” → Total assets`, correct: sign(e.assets) },
    { id: `o${idx}-l`, text: `Forgot: “${name}.” → Total liabilities`, correct: sign(e.liabilities) },
  ];
}

const JOURNAL_HINTS = [
  'Every adjusting entry has one income statement account (revenue or expense) and one balance sheet account, and never Cash.',
  'Deferrals reduce an asset (prepaid, supplies, via accumulated depreciation) or a liability (unearned revenue). Accruals create a receivable or a payable.',
  'Compute the amount first: the part used up, earned or incurred during this period only.',
];

export const M4_LESSONS: Lesson[] = [whyLesson, deferralsLesson, accrualsLesson, workedLesson];

export const M4_EXERCISES: Exercise[] = [
  {
    id: 'm4.types',
    moduleId: 'm4',
    stage: 'guided',
    title: 'Which kind of adjustment?',
    summary: 'Recognize deferrals, accruals and depreciation.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return {
        intro: [{ t: 'p', text: 'Each situation needs an adjusting entry at month end. Which kind?' }],
        spec: { kind: 'classify', categories: TYPES, items: r.sample(TYPE_POOL, 7) },
        hints: ['Was cash paid or received **before** the expense or revenue happened? That is a deferral (prepaid expense or unearned revenue).', 'Will cash move **after**? That is an accrual.'],
      };
    },
  },
  {
    id: 'm4.amounts',
    moduleId: 'm4',
    stage: 'guided',
    title: 'Calculate the adjustments',
    summary: 'Compute five adjustment amounts.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const adjs = r.sample(CALC_IDS, 5).map((id) => (ADJ[id] as (x: Rng) => Adj)(r));
      return {
        intro: [{ t: 'p', text: 'Compute the amount of each month-end adjustment:' }, { t: 'list', ordered: true, items: adjs.map((a) => a.text) }],
        spec: { kind: 'numeric', questions: adjs.map((a) => a.question as NumericQuestion) },
        hints: ['Prepaid: cost × months used ÷ total months. Supplies: balance − on hand.', 'Depreciation: (cost − salvage) ÷ life in months. Interest: principal × rate × months ÷ 12. Wages: daily amount × days.'],
      };
    },
  },
  {
    id: 'm4.entries',
    moduleId: 'm4',
    stage: 'guided',
    title: 'Record adjusting entries',
    summary: 'Journalize four month-end adjustments.',
    version: 1,
    build(seed) {
      const { company, tasks } = adjustmentTasks(seed, 4);
      return {
        intro: [{ t: 'p', text: `Record the month-end adjusting entries for **${company}**.` }],
        spec: { kind: 'journal', chartTemplate: 'service', entries: tasks },
        hints: JOURNAL_HINTS,
      };
    },
  },
  {
    id: 'm4.case.entries',
    moduleId: 'm4',
    stage: 'case',
    title: 'Case: month-end close',
    summary: 'Six adjustments, no hints.',
    version: 1,
    build(seed) {
      const { company, tasks } = adjustmentTasks(seed ^ 0x3c6ef372, 6);
      return { intro: [{ t: 'p', text: `Record ${company}’s adjusting entries.` }], spec: { kind: 'journal', chartTemplate: 'service', entries: tasks }, hints: [] };
    },
  },
  {
    id: 'm4.case.omitted',
    moduleId: 'm4',
    stage: 'case',
    title: 'Case: forgotten adjustments',
    summary: 'What happens to the statements when an adjustment is left out?',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x1b873593);
      const adjs = r.sample(ADJ_IDS, 3).map((id) => (ADJ[id] as (x: Rng) => Adj)(r));
      return {
        intro: [{ t: 'p', text: 'The accountant forgot each of these adjustments. For each, how are net income, total assets and total liabilities affected?' }],
        spec: { kind: 'classify', categories: EFFECTS, items: adjs.flatMap(omittedEffectItems) },
        hints: [],
      };
    },
  },
];

/** Exposed for the app's adjustments wizard examples and tests. */
export const M4_ADJUSTMENTS = ADJ;
