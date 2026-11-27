/** Module 7: Financial assets. Original text and examples. */
import { agingAllowance, bankReconciliation, fairValueAdjustment, formatMoney, noteMaturity, percentOfSales, pettyCashReplenishment } from '@ledgerlab/engine';
import type { ClassifyItem, KeyLine, NumericQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import { COMPANIES } from './transactions';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m).replace(/\.00$/, '');
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });

const cashLesson: Lesson = {
  id: 'm7.cash',
  moduleId: 'm7',
  kind: 'concept',
  title: 'Cash, internal control and petty cash',
  minutes: 10,
  blocks: [
    { t: 'p', text: '**Cash** includes currency, coins, bank balances and items a bank accepts for deposit. **Cash equivalents** are very short-term, highly liquid investments (generally maturing within three months of purchase).' },
    { t: 'h', text: 'Internal control over cash' },
    {
      t: 'list',
      items: [
        '**Separate duties**: the person who handles cash should not also record it or reconcile the bank account.',
        'Deposit all receipts promptly and intact; pay by check or bank transfer, never from cash receipts.',
        'Reconcile every bank account every month, done by someone who does not handle cash.',
      ],
    },
    { t: 'h', text: 'Petty cash' },
    { t: 'p', text: 'A small fund for minor payments. Establishing it: debit Petty Cash, credit Cash. Payments are not recorded one by one; when the fund runs low it is **replenished**: debit each expense from the receipts, credit Cash for the amount needed to restore the fund. Any difference goes to **Cash Short and Over**.' },
    { t: 'entry', caption: 'Replenishing a $300 fund with $42 on hand', lines: [{ account: 'Supplies Expense', debit: 120 * K }, { account: 'Delivery Expense', debit: 85 * K }, { account: 'Miscellaneous Expense', debit: 48 * K }, { account: 'Cash Short and Over', debit: 5 * K }, { account: 'Cash', credit: 258 * K }], memo: 'Receipts explain $253; $258 is missing, so the fund is $5 short.' },
  ],
};

const bankLesson: Lesson = {
  id: 'm7.bank',
  moduleId: 'm7',
  kind: 'concept',
  title: 'The bank reconciliation',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'The bank statement and the company’s Cash account rarely agree on the same date, because each side records some items before the other learns of them. A **bank reconciliation** explains every difference and finds errors.' },
    {
      t: 'table',
      head: ['Adjust the bank side for…', 'Adjust the book side for…'],
      rows: [
        ['+ Deposits in transit (recorded by us, not yet by the bank)', '+ Interest earned, collections made by the bank'],
        ['− Outstanding checks (written by us, not yet cleared)', '− Service charges, NSF (bounced) customer checks'],
        ['± Bank errors', '± Errors in our own books'],
      ],
    },
    { t: 'callout', tone: 'key', title: 'Only the book side needs journal entries', text: 'Items on the bank side will clear by themselves. Items on the book side are things the company has not recorded yet: each one needs an entry. An NSF check, for example, puts the amount back into Accounts Receivable.' },
    { t: 'callout', tone: 'tip', text: 'In LedgerLab, **Banking** builds the reconciliation from your Cash ledger: tick the items that cleared, enter what the bank recorded, and post the book-side entries.' },
  ],
};

const receivablesLesson: Lesson = {
  id: 'm7.receivables',
  moduleId: 'm7',
  kind: 'concept',
  title: 'Receivables and the allowance method',
  minutes: 14,
  blocks: [
    { t: 'p', text: 'Some customers will never pay. GAAP requires the **allowance method**: estimate the uncollectible amount in the same period as the sale, so bad debt expense is matched with the revenue, and receivables are shown at the amount expected to be collected (net realizable value).' },
    { t: 'entry', caption: 'Estimate (adjusting entry)', lines: [{ account: 'Bad Debt Expense', debit: 2400 * K }, { account: 'Allowance for Doubtful Accounts', credit: 2400 * K }] },
    { t: 'entry', caption: 'Write off a specific account', lines: [{ account: 'Allowance for Doubtful Accounts', debit: 300 * K }, { account: 'Accounts Receivable', credit: 300 * K }], memo: 'No expense here: it was recognized when estimated. Net receivables do not change.' },
    { t: 'p', text: 'If a written-off customer later pays, reverse the write-off (debit Accounts Receivable, credit the Allowance), then record the collection.' },
    {
      t: 'table',
      head: ['Approach', 'Estimate', 'Adjustment'],
      rows: [
        ['Percentage of sales (income statement)', 'Bad debt expense = % × credit sales', 'Record that amount, whatever the allowance balance is'],
        ['Aging of receivables (balance sheet)', 'The allowance should equal % × each age group', 'Record the difference between the required and the current allowance balance'],
      ],
    },
    { t: 'h', text: 'Notes receivable' },
    { t: 'p', text: '**Interest = principal × rate × time.** A 90-day, 8% note for $6,000 earns $6,000 × 8% × 90/360 = **$120**, so the maker pays $6,120 at maturity.' },
  ],
};

const securitiesLesson: Lesson = {
  id: 'm7.securities',
  moduleId: 'm7',
  kind: 'concept',
  title: 'Marketable securities and fair value',
  minutes: 8,
  blocks: [
    { t: 'p', text: 'Companies invest idle cash in stocks and bonds of other companies. At each balance sheet date most of these investments are reported at **fair value**. Where the change in value goes depends on the kind of security:' },
    {
      t: 'table',
      head: ['Kind of security', 'Reported at', 'Unrealized gains and losses go to'],
      rows: [
        ['Equity securities (stocks)', 'Fair value', 'Net income'],
        ['Debt securities: trading', 'Fair value', 'Net income'],
        ['Debt securities: available-for-sale', 'Fair value', 'Other comprehensive income, accumulated in stockholders’ equity (AOCI)'],
        ['Debt securities: held-to-maturity', 'Amortized cost', 'Not recognized'],
      ],
    },
    { t: 'callout', tone: 'warn', title: 'Current rule vs older textbooks', text: 'Since 2018 (ASU 2016-01) unrealized gains and losses on **equity** securities are reported in net income. Older material sent them to equity for “available-for-sale” stocks; that category now applies only to debt securities. Your instructor may tell you which treatment to use in exercises.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm7.worked',
  moduleId: 'm7',
  kind: 'worked_example',
  title: 'Worked example: a bank reconciliation',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'Olive Grove Catering, May 31. Bank statement $8,900; Cash account $9,395.' },
    {
      t: 'steps',
      steps: [
        { title: 'Bank side', body: [{ t: 'table', head: ['', 'Amount'], numeric: [1], rows: [['Balance per bank', '$8,900'], ['Add: deposit in transit', '$1,200'], ['Less: outstanding checks #118 and #121', '($860)'], ['**Adjusted bank balance**', '**$9,240**']] }] },
        {
          title: 'Book side',
          body: [
            { t: 'table', head: ['', 'Amount'], numeric: [1], rows: [['Balance per books', '$9,395'], ['Add: note collected by the bank', '$200'], ['Add: interest earned', '$12'], ['Less: service charge', '($25)'], ['Less: NSF check from a customer', '($330)'], ['Less: error, check #104 for $70 recorded as $58', '($12)'], ['**Adjusted book balance**', '**$9,240**']] },
            { t: 'p', text: 'Both sides agree, so every difference is explained.' },
          ],
        },
        {
          title: 'Journal entries (book side only)',
          body: [
            { t: 'entry', lines: [{ account: 'Cash', debit: 212 * K }, { account: 'Notes Receivable', credit: 200 * K }, { account: 'Interest Revenue', credit: 12 * K }] },
            { t: 'entry', lines: [{ account: 'Bank Service Charges', debit: 25 * K }, { account: 'Accounts Receivable', debit: 330 * K }, { account: 'Supplies Expense (check #104)', debit: 12 * K }, { account: 'Cash', credit: 367 * K }] },
          ],
        },
      ],
    },
  ],
};

// ── Generators ─────────────────────────────────────────────────────

function bankData(r: Rng) {
  const adjusted = r.money(6000, 20000, 10);
  const dit = r.money(300, 2500, 5);
  const checks = [r.money(80, 900, 5), r.money(80, 900, 5)];
  const fee = r.money(10, 40, 1);
  const nsf = r.money(100, 600, 5);
  const interest = r.money(3, 30, 1);
  const collection = r.pick([0, r.money(200, 1500, 50)]);
  const bank = adjusted - dit + checks[0]! + checks[1]!;
  const book = adjusted + fee + nsf - interest - collection;
  return { adjusted, dit, checks, fee, nsf, interest, collection, bank, book, company: r.pick(COMPANIES) };
}

function bankIntro(d: ReturnType<typeof bankData>): string[] {
  return [
    `Balance per bank statement ${$(d.bank)}; balance in the Cash account ${$(d.book)}.`,
    `A deposit of ${$(d.dit)} made on the last day is not on the statement.`,
    `Checks of ${$(d.checks[0]!)} and ${$(d.checks[1]!)} have not cleared the bank.`,
    `The statement shows a service charge of ${$(d.fee)}, a customer’s check for ${$(d.nsf)} returned NSF, and interest earned of ${$(d.interest)}.${d.collection ? ` The bank also collected a ${$(d.collection)} note receivable for the company (no interest).` : ''}`,
  ];
}

function receivableTasks(r: Rng): JournalTask[] {
  const writeOff = r.money(150, 1200, 5);
  const recovered = r.money(100, 800, 5);
  const sales = r.money(100000, 500000, 1000);
  const bp = r.pick([50, 100, 150, 200]);
  const estimate = percentOfSales(sales, bp);
  return [
    { id: 'r1', date: '2026-12-31', prompt: `Credit sales for the year were ${$(sales)}; experience shows ${bp / 100}% are never collected. Record bad debt expense (percentage of sales).`, key: { lines: [dr('bad_debt_expense', estimate, 'The estimate is matched with this year’s sales.'), cr('allowance_doubtful', estimate, 'Credit the contra account: we do not yet know which customers will not pay.')] } },
    { id: 'r2', date: '2027-02-10', prompt: `A customer who owes ${$(writeOff)} has gone out of business. Write off the account.`, key: { lines: [dr('allowance_doubtful', writeOff, 'The loss was already expensed when estimated; use up part of the allowance.'), cr('accounts_receivable', writeOff, 'Remove the customer’s balance.')], commonMistakes: [] } },
    { id: 'r3', date: '2027-03-05', prompt: `A customer whose ${$(recovered)} account was written off last year unexpectedly pays in full. Reinstate the account (first entry only).`, key: { lines: [dr('accounts_receivable', recovered, 'Reverse the write-off.'), cr('allowance_doubtful', recovered)] } },
  ];
}

function securitiesItems(r: Rng): { items: ClassifyItem[]; questions: NumericQuestion[]; text: string[] } {
  const cases = [
    { name: 'shares of a listed company', cls: 'equity' as const },
    { name: 'corporate bonds held for active trading', cls: 'trading_debt' as const },
    { name: 'government bonds classified as available-for-sale', cls: 'afs_debt' as const },
    { name: 'bonds the company intends and is able to hold to maturity', cls: 'htm_debt' as const },
  ];
  const picks = r.sample(cases, 3);
  const items: ClassifyItem[] = [];
  const questions: NumericQuestion[] = [];
  const text: string[] = [];
  picks.forEach((c, i) => {
    const cost = r.money(5000, 30000, 100);
    const fv = cost + r.pick([-1, 1]) * r.money(200, 3000, 50);
    const adj = fairValueAdjustment({ carrying: cost, fairValue: fv, classification: c.cls });
    text.push(`${i + 1}. ${$(cost)} of ${c.name}; fair value at year end ${$(fv)}.`);
    items.push({ id: `s${i}`, text: `${i + 1}. Where is the change in value reported?`, correct: adj.reportedIn, explain: adj.reportedIn === 'none' ? 'Held-to-maturity debt is carried at amortized cost.' : adj.reportedIn === 'oci' ? 'Available-for-sale debt: other comprehensive income.' : 'Equity and trading securities: net income.' });
    questions.push({ id: `v${i}`, label: `${i + 1}. Unrealized gain (+) or loss (−) recognized this year`, answer: adj.change });
  });
  return { items, questions, text };
}

const PLACES = [
  { id: 'net_income', label: 'Net income' },
  { id: 'oci', label: 'Other comprehensive income' },
  { id: 'none', label: 'Not recognized' },
];

export const M7_LESSONS: Lesson[] = [cashLesson, bankLesson, receivablesLesson, securitiesLesson, workedLesson];

export const M7_EXERCISES: Exercise[] = [
  {
    id: 'm7.bankrec',
    moduleId: 'm7',
    stage: 'guided',
    title: 'Prepare a bank reconciliation',
    summary: 'Find the adjusted balances on both sides.',
    version: 1,
    build(seed) {
      const d = bankData(rng(seed));
      const rec = bankReconciliation({
        bankBalance: d.bank,
        bookBalance: d.book,
        depositsInTransit: [d.dit],
        outstandingChecks: d.checks,
        bookItems: [
          { kind: 'service_charge', amount: -d.fee, description: 'fee' },
          { kind: 'nsf', amount: -d.nsf, description: 'nsf' },
          { kind: 'interest', amount: d.interest, description: 'interest' },
          ...(d.collection ? [{ kind: 'collection' as const, amount: d.collection, description: 'collection' }] : []),
        ],
      });
      return {
        intro: [{ t: 'p', text: `${d.company}, month end:` }, { t: 'list', items: bankIntro(d) }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'bank', label: 'Adjusted bank balance', answer: rec.adjustedBank, mistakes: [{ value: d.bank + d.dit + d.checks[0]! + d.checks[1]!, message: 'Outstanding checks are subtracted from the bank balance.' }] },
            { id: 'book', label: 'Adjusted book balance', answer: rec.adjustedBook, mistakes: [{ value: d.book + d.nsf - d.fee + d.interest + d.collection, message: 'An NSF check reduces the book balance: the deposit was not good.' }] },
          ],
        },
        hints: ['Bank side: + deposits in transit, − outstanding checks.', 'Book side: + interest and collections, − service charges and NSF checks.', 'Both adjusted balances must be equal.'],
      };
    },
  },
  {
    id: 'm7.bankentries',
    moduleId: 'm7',
    stage: 'guided',
    title: 'Record the book-side adjustments',
    summary: 'Journal entries from a bank reconciliation.',
    version: 1,
    build(seed) {
      const d = bankData(rng(seed));
      const date = '2026-06-30';
      const tasks: JournalTask[] = [
        { id: 'b1', date, prompt: `Bank service charge of ${$(d.fee)}.`, key: { lines: [dr('bank_charges', d.fee, 'A cost of the bank account.'), cr('cash', d.fee, 'The bank has already taken the money.')] } },
        { id: 'b2', date, prompt: `A customer’s check for ${$(d.nsf)} was returned NSF.`, key: { lines: [dr('accounts_receivable', d.nsf, 'The customer still owes the money.'), cr('cash', d.nsf, 'The deposit did not add to cash after all.')] } },
        { id: 'b3', date, prompt: `Interest of ${$(d.interest)} credited by the bank.`, key: { lines: [dr('cash', d.interest), cr('interest_revenue', d.interest, 'Interest earned is revenue.')] } },
      ];
      if (d.collection) tasks.push({ id: 'b4', date, prompt: `The bank collected a ${$(d.collection)} note receivable on the company’s behalf.`, key: { lines: [dr('cash', d.collection), cr('notes_receivable', d.collection, 'The note has been paid.')] } });
      return { intro: [{ t: 'p', text: `Record the entries needed after ${d.company}’s bank reconciliation.` }], spec: { kind: 'journal', chartTemplate: 'service', entries: tasks }, hints: ['Only book-side items need entries. Deposits in transit and outstanding checks clear on their own.'] };
    },
  },
  {
    id: 'm7.allowance',
    moduleId: 'm7',
    stage: 'guided',
    title: 'Estimate bad debts two ways',
    summary: 'Percentage of sales vs aging of receivables.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const sales = r.money(200000, 800000, 1000);
      const bp = r.pick([50, 100, 150]);
      const buckets = [
        { label: 'Current', amount: r.money(20000, 80000, 100), rateBp: 100 },
        { label: '1–30 days past due', amount: r.money(5000, 20000, 100), rateBp: 400 },
        { label: '31–90 days past due', amount: r.money(2000, 8000, 100), rateBp: 1500 },
        { label: 'Over 90 days past due', amount: r.money(500, 3000, 100), rateBp: 4000 },
      ];
      const debitBalance = r.pick([true, false]);
      const balance = (debitBalance ? -1 : 1) * r.money(100, 900, 10);
      const aging = agingAllowance(buckets, balance);
      return {
        intro: [
          { t: 'p', text: `Credit sales for the year: ${$(sales)}. The Allowance for Doubtful Accounts has a ${balance < 0 ? 'debit' : 'credit'} balance of ${$(Math.abs(balance))} before adjustment.` },
          { t: 'table', head: ['Age', 'Receivables', 'Estimated uncollectible'], numeric: [1, 2], rows: buckets.map((b) => [b.label, $(b.amount), `${b.rateBp / 100}%`]) },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'pos', label: `Bad debt expense using ${bp / 100}% of credit sales`, answer: percentOfSales(sales, bp) },
            { id: 'req', label: 'Required allowance under the aging method', answer: aging.required },
            {
              id: 'exp',
              label: 'Bad debt expense under the aging method',
              answer: aging.adjustment,
              mistakes: [{ value: aging.required, message: 'Adjust for the existing allowance balance.' }, { value: aging.required + balance, message: 'A debit balance must be added to, a credit balance subtracted from, the required amount.' }],
            },
          ],
        },
        hints: ['Percentage of sales ignores the current allowance balance.', 'Aging: compute the balance the allowance should have, then record the difference from what it has.', 'If the allowance has a debit balance, the adjustment must be larger than the required amount.'],
      };
    },
  },
  {
    id: 'm7.allowance-entries',
    moduleId: 'm7',
    stage: 'guided',
    title: 'Journalize estimates, write-offs and recoveries',
    summary: 'The allowance method in the journal.',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Record each transaction using the allowance method.' }], spec: { kind: 'journal', chartTemplate: 'service', entries: receivableTasks(rng(seed)) }, hints: ['Estimates: Bad Debt Expense / Allowance. Write-offs: Allowance / Accounts Receivable, with no expense.'] };
    },
  },
  {
    id: 'm7.notes',
    moduleId: 'm7',
    stage: 'guided',
    title: 'Notes receivable: interest and maturity',
    summary: 'Interest on a 360-day year.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const principal = r.money(2000, 20000, 500);
      const bp = r.pick([600, 750, 800, 900, 1200]);
      const days = r.pick([30, 60, 90, 120]);
      const n = noteMaturity({ principal, rateBp: bp, days, issued: '2026-05-01' });
      return {
        intro: [{ t: 'p', text: `On May 1 a customer signs a ${days}-day, ${bp / 100}% note for ${$(principal)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'int', label: 'Interest at maturity', answer: n.interest, mistakes: [{ value: Math.round((principal * bp) / 10000), message: 'That is a full year; multiply by days ÷ 360.' }] },
            { id: 'mv', label: 'Maturity value', answer: n.maturityValue },
          ],
        },
        hints: ['Interest = principal × rate × days ÷ 360.', 'Maturity value = principal + interest.'],
      };
    },
  },
  {
    id: 'm7.case.securities',
    moduleId: 'm7',
    stage: 'case',
    title: 'Case: marketable securities',
    summary: 'Classify and measure fair-value changes.',
    version: 1,
    build(seed) {
      const s = securitiesItems(rng(seed));
      return { intro: [{ t: 'list', items: s.text }], spec: { kind: 'classify', categories: PLACES, items: s.items }, hints: [] };
    },
  },
  {
    id: 'm7.case.cash',
    moduleId: 'm7',
    stage: 'case',
    title: 'Case: cash and receivables',
    summary: 'Reconciliation, petty cash and bad debts together.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x510e527f);
      const d = bankData(r);
      const rec = bankReconciliation({ bankBalance: d.bank, bookBalance: d.book, depositsInTransit: [d.dit], outstandingChecks: d.checks, bookItems: [{ kind: 'service_charge', amount: -d.fee, description: '' }, { kind: 'nsf', amount: -d.nsf, description: '' }, { kind: 'interest', amount: d.interest, description: '' }, ...(d.collection ? [{ kind: 'collection' as const, amount: d.collection, description: '' }] : [])] });
      const fund = r.pick([200, 250, 300, 500]) * K;
      const receipts = [r.money(20, 80, 1), r.money(20, 80, 1), r.money(10, 60, 1)];
      const short = r.money(0, 6, 1);
      const onHand = fund - receipts.reduce((s, x) => s + x, 0) - short;
      const pc = pettyCashReplenishment({ fund, cashOnHand: onHand, receipts });
      return {
        intro: [
          { t: 'list', items: bankIntro(d) },
          { t: 'p', text: `The ${$(fund)} petty cash fund holds ${$(onHand)} and receipts for ${receipts.map($).join(', ')}.` },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'adj', label: 'Correct cash balance (adjusted)', answer: rec.adjustedBook },
            { id: 'pc', label: 'Check needed to replenish petty cash', answer: pc.replenish },
            { id: 'so', label: 'Cash short (+) or over (−)', answer: pc.shortOver },
          ],
        },
        hints: [],
      };
    },
  },
];
