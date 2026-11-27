/** Module 3: The accounting cycle, capturing economic events. Original text and examples. */
import { Book, makeFiscalYear, trialBalance, type DraftEntry } from '@ledgerlab/engine';
import type { ChoiceQuestion, ClassifyItem, JournalKey } from '@ledgerlab/grader';
import { rng } from './rng';
import { BASIC_TEMPLATES, COMPANIES, COMPOUND_TEMPLATES, genTx, monthDates, SERVICE_CHART } from './transactions';
import type { Block, Exercise, JournalTask, Lesson } from './types';

const K = 100;

const accountsLesson: Lesson = {
  id: 'm3.accounts',
  moduleId: 'm3',
  kind: 'concept',
  title: 'Accounts, the ledger and the T-account',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'An **account** is a record of the increases and decreases in one item, such as Cash, Accounts Payable or Service Revenue. The list of all accounts a business uses, each with a number, is its **chart of accounts**. All the accounts together form the **ledger**.' },
    { t: 'p', text: 'Numbers usually follow the order of the statements: 1000s assets, 2000s liabilities, 3000s equity, 4000s revenue, 5000s–8000s expenses. Open **Company → Chart of accounts** in any company file to see one.' },
    { t: 'h', text: 'The T-account' },
    { t: 'p', text: 'A **T-account** is a simple picture of an account: the left side is the **debit** side and the right side is the **credit** side. “Debit” and “credit” just mean left and right. Neither means good or bad.' },
    { t: 'taccounts', accounts: [{ name: 'Cash', debits: [5000 * K, 1200 * K], credits: [800 * K, 300 * K] }] },
    { t: 'p', text: 'Here Cash has $6,200 of debits and $1,100 of credits, so its balance is a **$5,100 debit**. The balance sits on the side with the larger total.' },
  ],
};

const rulesLesson: Lesson = {
  id: 'm3.rules',
  moduleId: 'm3',
  kind: 'concept',
  title: 'Debit and credit rules',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'The rules follow from the accounting equation. Accounts on the left of the equation (assets) increase on the left (debit). Accounts on the right (liabilities and equity) increase on the right (credit).' },
    {
      t: 'table',
      head: ['Account type', 'Increase with', 'Decrease with', 'Normal balance'],
      rows: [
        ['Assets', 'Debit', 'Credit', 'Debit'],
        ['Liabilities', 'Credit', 'Debit', 'Credit'],
        ['Stockholders’ equity (common stock, retained earnings)', 'Credit', 'Debit', 'Credit'],
        ['Revenues (increase equity)', 'Credit', 'Debit', 'Credit'],
        ['Expenses (decrease equity)', 'Debit', 'Credit', 'Debit'],
        ['Dividends (decrease equity)', 'Debit', 'Credit', 'Debit'],
      ],
    },
    { t: 'callout', tone: 'key', title: 'Double-entry', text: 'Every transaction is recorded with **equal debits and credits**. That is what keeps the accounting equation in balance after every entry.' },
    { t: 'callout', tone: 'tip', title: 'Why expenses are debits', text: 'Expenses reduce equity, and equity decreases with debits. So recording an expense as a debit is the same as saying “equity went down”.' },
    { t: 'p', text: 'Some accounts work in reverse to reduce a related account. These are called **contra accounts**, for example Accumulated Depreciation, which reduces Equipment and has a normal credit balance. You will use them from Module 4 onward.' },
  ],
};

const cycleLesson: Lesson = {
  id: 'm3.cycle',
  moduleId: 'm3',
  kind: 'concept',
  title: 'Journal, posting and the trial balance',
  minutes: 12,
  blocks: [
    {
      t: 'list',
      ordered: true,
      items: [
        '**Analyse** the transaction: which accounts change, in which direction, and by how much?',
        '**Journalize**: record the entry in the general journal with its date, the debits first, the credits indented, and a short explanation.',
        '**Post**: copy each debit and credit to its ledger account. In LedgerLab, posting happens the moment you press **Post entry**.',
        '**Prepare a trial balance**: list every account balance and check that total debits equal total credits.',
      ],
    },
    { t: 'entry', caption: 'A journal entry', date: 'Jan 3', lines: [{ account: 'Supplies', debit: 450 * K }, { account: 'Accounts Payable', credit: 450 * K }], memo: 'Bought supplies on account.' },
    { t: 'h', text: 'What a trial balance does not prove' },
    { t: 'p', text: 'A balanced trial balance shows that debits equal credits. It does **not** catch:' },
    {
      t: 'list',
      items: [
        'a transaction that was never recorded;',
        'an entry posted to the wrong account but on the correct side (e.g. Supplies instead of Equipment);',
        'an entry recorded twice;',
        'equal errors on both sides (e.g. $500 typed as $50 in both the debit and the credit).',
      ],
    },
    { t: 'callout', tone: 'tip', text: 'If a trial balance does not balance and the difference divides evenly by 9, look for two transposed digits (e.g. 54 typed as 45). If the difference is twice an amount, look for an amount posted to the wrong side.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm3.worked',
  moduleId: 'm3',
  kind: 'worked_example',
  title: 'Worked example: from journal to trial balance',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Summit Lawn Care’s first week of April, analysed, journalized, posted and summarized.' },
    {
      t: 'steps',
      steps: [
        { title: 'Apr 1: owners invest $8,000 for common stock', body: [{ t: 'entry', lines: [{ account: 'Cash', debit: 8000 * K }, { account: 'Common Stock', credit: 8000 * K }] }, { t: 'p', text: 'Cash (asset) increases → debit. Common Stock (equity) increases → credit.' }] },
        { title: 'Apr 2: buy a mower for $2,500 cash', body: [{ t: 'entry', lines: [{ account: 'Equipment', debit: 2500 * K }, { account: 'Cash', credit: 2500 * K }] }, { t: 'p', text: 'One asset up (debit), one asset down (credit).' }] },
        { title: 'Apr 5: mow lawns, bill customers $1,300', body: [{ t: 'entry', lines: [{ account: 'Accounts Receivable', debit: 1300 * K }, { account: 'Service Revenue', credit: 1300 * K }] }, { t: 'p', text: 'Revenue is earned when the work is done, even if cash comes later.' }] },
        { title: 'Apr 7: pay $400 fuel and maintenance', body: [{ t: 'entry', lines: [{ account: 'Repairs and Maintenance Expense', debit: 400 * K }, { account: 'Cash', credit: 400 * K }] }] },
        {
          title: 'Post to the ledger',
          body: [
            {
              t: 'taccounts',
              accounts: [
                { name: 'Cash', debits: [8000 * K], credits: [2500 * K, 400 * K] },
                { name: 'Accounts Receivable', debits: [1300 * K], credits: [] },
                { name: 'Equipment', debits: [2500 * K], credits: [] },
                { name: 'Common Stock', debits: [], credits: [8000 * K] },
                { name: 'Service Revenue', debits: [], credits: [1300 * K] },
                { name: 'Repairs and Maintenance Expense', debits: [400 * K], credits: [] },
              ],
            },
          ],
        },
        {
          title: 'Trial balance, April 7',
          body: [
            {
              t: 'table',
              head: ['Account', 'Debit', 'Credit'],
              numeric: [1, 2],
              rows: [
                ['Cash', '$5,100', ''], ['Accounts Receivable', '$1,300', ''], ['Equipment', '$2,500', ''], ['Common Stock', '', '$8,000'],
                ['Service Revenue', '', '$1,300'], ['Repairs and Maintenance Expense', '$400', ''], ['**Totals**', '**$9,300**', '**$9,300**'],
              ],
            },
          ],
        },
      ],
    },
  ],
};

// ── Exercises ──────────────────────────────────────────────────────

const SIDES = [
  { id: 'debit', label: 'Debit' },
  { id: 'credit', label: 'Credit' },
];

const TB_POOL: ChoiceQuestion[] = [
  { id: 't1', prompt: 'A $600 payment of rent was never recorded. Will the trial balance still balance?', choices: [{ id: 'y', text: 'Yes, it still balances' }, { id: 'n', text: 'No, it will be out of balance', feedback: 'Nothing was recorded on either side, so debits still equal credits.' }], correct: 'y', explain: 'Omitted transactions are not detected by a trial balance.' },
  { id: 't2', prompt: 'A $750 debit to Supplies was posted as a $750 debit to Equipment. Will the trial balance still balance?', choices: [{ id: 'y', text: 'Yes, it still balances' }, { id: 'n', text: 'No, it will be out of balance', feedback: 'The debit is still a debit of the right amount, just in the wrong account.' }], correct: 'y', explain: 'Posting to the wrong account on the correct side is not detected.' },
  { id: 't3', prompt: 'A $300 credit to Cash was posted as a debit to Cash. By how much will the trial balance be out of balance?', choices: [{ id: 'a', text: '$300', feedback: 'The debit side gains $300 and the credit side loses $300.' }, { id: 'b', text: '$600' }, { id: 'c', text: 'It still balances', feedback: 'Switching sides changes both totals.' }], correct: 'b', explain: 'Wrong-side errors create a difference of twice the amount.' },
  { id: 't4', prompt: 'A $1,250 debit was posted as $1,520. The difference in the trial balance is $270. What does a difference divisible by 9 suggest?', choices: [{ id: 'a', text: 'Two digits were transposed' }, { id: 'b', text: 'An entry was recorded twice', feedback: 'A duplicate entry adds to both sides equally.' }, { id: 'c', text: 'A transaction was omitted', feedback: 'An omission affects neither side.' }], correct: 'a' },
  { id: 't5', prompt: 'The same $900 sale was journalized and posted twice. Will the trial balance balance?', choices: [{ id: 'y', text: 'Yes, it still balances' }, { id: 'n', text: 'No', feedback: 'Both the debit and the credit were duplicated.' }], correct: 'y' },
  { id: 't6', prompt: 'Which of these does the trial balance prove?', choices: [{ id: 'a', text: 'Total debits equal total credits in the ledger' }, { id: 'b', text: 'Every transaction was recorded correctly', feedback: 'It cannot detect omitted or misclassified entries.' }, { id: 'c', text: 'Net income is correct', feedback: 'A wrong account or a missing entry can distort net income without unbalancing the trial balance.' }], correct: 'a' },
];

const INCREASE_POOL: ClassifyItem[] = [
  { id: 'x1', text: 'Increase Cash', correct: 'debit' },
  { id: 'x2', text: 'Decrease Cash', correct: 'credit' },
  { id: 'x3', text: 'Increase Accounts Payable', correct: 'credit' },
  { id: 'x4', text: 'Decrease Accounts Payable', correct: 'debit' },
  { id: 'x5', text: 'Increase Service Revenue', correct: 'credit' },
  { id: 'x6', text: 'Increase Rent Expense', correct: 'debit', explain: 'Expenses increase with debits because they reduce equity.' },
  { id: 'x7', text: 'Increase Common Stock', correct: 'credit' },
  { id: 'x8', text: 'Increase Dividends', correct: 'debit', explain: 'Dividends reduce equity, so they increase with debits.' },
  { id: 'x9', text: 'Decrease Accounts Receivable', correct: 'credit' },
  { id: 'x10', text: 'Increase Unearned Service Revenue', correct: 'credit', explain: 'Unearned revenue is a liability.' },
  { id: 'x11', text: 'Decrease Prepaid Insurance', correct: 'credit' },
  { id: 'x12', text: 'Increase Notes Payable', correct: 'credit' },
];

/** Normal-balance items drawn from the real service chart (so explanations match the app). */
function normalBalanceItems(seed: number): ClassifyItem[] {
  const r = rng(seed);
  const pool = SERVICE_CHART.accounts.filter((a) => a.subtype !== 'income_summary');
  const picks = r.sample(pool, 10);
  // Always include at least one contra account or dividends to make it interesting.
  if (!picks.some((a) => a.isContra)) {
    const contra = r.pick(pool.filter((a) => a.isContra));
    picks[picks.length - 1] = contra;
  }
  return picks.map((a) => ({
    id: a.id,
    text: a.name,
    correct: a.normalBalance,
    explain: a.isContra
      ? `${a.name} is a contra account: it reduces ${a.contraOfId ? SERVICE_CHART.get(a.contraOfId)?.name ?? 'a related account' : 'equity'} and carries the opposite balance.`
      : `${a.name} is ${a.type === 'asset' ? 'an asset' : a.type === 'expense' ? 'an expense' : a.type === 'revenue' ? 'a revenue' : a.type === 'liability' ? 'a liability' : 'an equity'} account.`,
  }));
}

function journalTasks(seed: number, count: number, compound: number): { company: string; tasks: JournalTask[] } {
  const r = rng(seed);
  const company = r.pick(COMPANIES);
  const ids = [...r.sample(BASIC_TEMPLATES.filter((t) => t !== 'issue_stock'), count - 1 - compound), ...r.sample(COMPOUND_TEMPLATES, compound)];
  const order = ['issue_stock', ...r.shuffle(ids)];
  const dates = monthDates(r, order.length);
  const tasks = order.map((tid, i) => {
    const tx = genTx(tid, r);
    const key: JournalKey = { lines: tx.lines, ...(tx.mistakes && { commonMistakes: tx.mistakes }) };
    return { id: `e${i + 1}`, date: dates[i] as string, prompt: tx.text, key };
  });
  return { company, tasks };
}

const JOURNAL_HINTS = [
  'Name the accounts first. Look for words like “on account” (Accounts Payable or Receivable), “in advance” (prepaid or unearned) and “paid” (Cash).',
  'For each account, decide: is it increasing or decreasing? Then apply the rules: assets, expenses and dividends increase with debits; liabilities, equity and revenues increase with credits.',
  'Total debits must equal total credits. The live totals under each entry show the difference.',
];

export const M3_LESSONS: Lesson[] = [accountsLesson, rulesLesson, cycleLesson, workedLesson];

export const M3_EXERCISES: Exercise[] = [
  {
    id: 'm3.increase',
    moduleId: 'm3',
    stage: 'guided',
    title: 'Debit or credit?',
    summary: 'Which side increases or decreases each account?',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return {
        intro: [{ t: 'p', text: 'For each change, choose whether it is recorded with a debit or a credit.' }],
        spec: { kind: 'classify', categories: SIDES, items: r.sample(INCREASE_POOL, 8) },
        hints: ['Assets: debit to increase. Liabilities and equity: credit to increase.', 'Revenues act like equity (credit to increase); expenses and dividends reduce equity (debit to increase).'],
      };
    },
  },
  {
    id: 'm3.normal',
    moduleId: 'm3',
    stage: 'guided',
    title: 'Normal balances',
    summary: 'Ten accounts from a real chart of accounts.',
    version: 1,
    build(seed) {
      return {
        intro: [{ t: 'p', text: 'Choose the normal balance of each account. An account’s normal balance is the side on which it increases.' }],
        spec: { kind: 'classify', categories: SIDES, items: normalBalanceItems(seed) },
        hints: ['Normal balance = the side that increases the account.', 'Contra accounts have the opposite normal balance to the account they reduce.'],
      };
    },
  },
  {
    id: 'm3.journal',
    moduleId: 'm3',
    stage: 'guided',
    title: 'Journalize transactions',
    summary: 'Record four transactions with the same account picker as the real journal.',
    version: 1,
    build(seed) {
      const { company, tasks } = journalTasks(seed, 4, 0);
      return {
        intro: [{ t: 'p', text: `Record these transactions for **${company}** in the general journal. Use the accounts in the service-business chart of accounts.` }],
        spec: { kind: 'journal', chartTemplate: 'service', entries: tasks },
        hints: JOURNAL_HINTS,
      };
    },
  },
  {
    id: 'm3.tberrors',
    moduleId: 'm3',
    stage: 'guided',
    title: 'What a trial balance catches',
    summary: 'Which errors make a trial balance not balance?',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return {
        intro: [{ t: 'p', text: 'Think about what each error does to total debits and total credits.' }],
        spec: { kind: 'choice', questions: r.sample(TB_POOL, 4).map((q) => ({ ...q, choices: r.shuffle(q.choices) })) },
        hints: ['If an error affects debits and credits by the same amount, the trial balance still balances.'],
      };
    },
  },
  {
    id: 'm3.case.journal',
    moduleId: 'm3',
    stage: 'case',
    title: 'Case: a month in the journal',
    summary: 'Six transactions, including compound entries. No hints.',
    version: 1,
    build(seed) {
      const { company, tasks } = journalTasks(seed ^ 0x2c1b3c6d, 6, 2);
      return {
        intro: [{ t: 'p', text: `Journalize ${company}’s transactions for the month.` }],
        spec: { kind: 'journal', chartTemplate: 'service', entries: tasks },
        hints: [],
      };
    },
  },
  {
    id: 'm3.case.tb',
    moduleId: 'm3',
    stage: 'case',
    title: 'Case: post and prepare the trial balance',
    summary: 'Post a set of journal entries in your head (or on paper) and find the key balances.',
    version: 1,
    build(seed) {
      const { company, tasks } = journalTasks(seed ^ 0x7f4a7c15, 7, 1);
      const fy = makeFiscalYear(`${tasks[0]!.date.slice(0, 4)}-01-01`);
      const book = new Book({ chart: SERVICE_CHART, fiscalYears: [fy] });
      for (const t of tasks) book.postOrThrow({ date: t.date, entryType: 'standard', lines: t.key.lines } satisfies DraftEntry);
      const asOf = tasks.at(-1)!.date;
      const tb = trialBalance(SERVICE_CHART, book.entries, { asOf, kind: 'adjusted' });
      const bal = (id: string) => {
        const row = tb.rows.find((x) => x.account.id === id);
        return row ? row.debit - row.credit : 0;
      };
      const cash = bal('cash');
      const name = (id: string) => SERVICE_CHART.require(id).name;
      const entryBlocks: Block[] = tasks.map((t) => ({
        t: 'entry',
        date: t.date,
        lines: t.key.lines.map((l) => ({ account: name(l.accountId), ...(l.debit && { debit: l.debit }), ...(l.credit && { credit: l.credit }) })),
        memo: t.prompt,
      }));
      return {
        intro: [{ t: 'p', text: `These entries are ${company}’s first month. Post them to T-accounts and answer the questions.` }, ...entryBlocks],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'cash', label: 'Ending balance of Cash (enter a debit balance as a positive number)', answer: cash },
            { id: 'accounts', label: 'Number of accounts with a balance on the trial balance', answer: tb.rows.length, isMoney: false },
            { id: 'total', label: 'Trial balance total debits', answer: tb.totalDebit, mistakes: [{ value: tb.totalDebit * 2, message: 'Add only the debit column; the credit column has the same total.' }] },
          ],
        },
        hints: [],
      };
    },
  },
];
