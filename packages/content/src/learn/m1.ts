/** Module 1: Accounting and decision making. Original text and examples. */
import type { ChoiceQuestion, ClassifyItem, EquationItem } from '@ledgerlab/grader';
import { rng } from './rng';
import { BASIC_TEMPLATES, COMPANIES, equationEffect, genTx } from './transactions';
import type { Exercise, Lesson, VisualizerStep } from './types';

const K = 100; // dollars → cents

const usersLesson: Lesson = {
  id: 'm1.users',
  moduleId: 'm1',
  kind: 'concept',
  title: 'Accounting, its users and forms of business',
  minutes: 10,
  blocks: [
    { t: 'p', text: '**Accounting** is the system that identifies, measures, records and communicates information about an organization’s economic activities so that people can make better decisions.' },
    { t: 'h', text: 'Who uses accounting information?' },
    {
      t: 'table',
      head: ['User', 'Typical question', 'Kind of accounting'],
      rows: [
        ['Managers and employees', 'Which product line is most profitable? Can we afford a new hire?', 'Managerial (internal)'],
        ['Investors (owners, potential owners)', 'Will this company earn a good return on my money?', 'Financial (external)'],
        ['Lenders and suppliers (creditors)', 'Will the company be able to repay what it owes, on time?', 'Financial (external)'],
        ['Tax authorities and regulators', 'Is the reported income correct? Are the rules followed?', 'Tax and regulatory reporting'],
        ['Customers and the public', 'Will this business still be around to honour its warranty?', 'Financial (external)'],
      ],
    },
    {
      t: 'callout',
      tone: 'key',
      title: 'Financial accounting',
      text: 'This course is about **financial accounting**: general-purpose financial statements prepared for people outside the business, mainly present and potential investors and creditors, who cannot demand custom reports.',
    },
    { t: 'h', text: 'Forms of business organization' },
    {
      t: 'table',
      head: ['Form', 'Owners', 'Owners’ liability for business debts', 'Income tax', 'Owners’ equity is called'],
      rows: [
        ['Sole proprietorship', 'One person', 'Unlimited (personal assets at risk)', 'Owner pays tax on business income', 'Owner’s capital'],
        ['Partnership', 'Two or more partners', 'Generally unlimited for general partners', 'Partners pay tax on their shares', 'Partners’ capital'],
        ['Corporation', 'Stockholders (any number)', 'Limited to the amount invested', 'Corporation pays tax; dividends are taxed again to owners', 'Stockholders’ equity'],
        ['Limited liability company (LLC)', 'Members', 'Limited', 'Usually taxed like a partnership', 'Members’ equity'],
      ],
    },
    {
      t: 'callout',
      tone: 'tip',
      text: 'Whatever the legal form, accounting treats the business as separate from its owners (the **economic entity** idea). The owner’s personal car is not on the business’s books, even for a sole proprietorship.',
    },
  ],
};

const rulesLesson: Lesson = {
  id: 'm1.rules',
  moduleId: 'm1',
  kind: 'concept',
  title: 'The rules: GAAP, IFRS, the conceptual framework and ethics',
  minutes: 14,
  blocks: [
    { t: 'p', text: 'Outsiders can only rely on financial statements if every company follows the same rules. Those rules are called **generally accepted accounting principles (GAAP)**.' },
    {
      t: 'list',
      items: [
        '**FASB** (Financial Accounting Standards Board), a private body, sets US GAAP. The **SEC** has legal authority over the reporting of public companies in the US and recognizes the FASB’s standards.',
        '**IASB** (International Accounting Standards Board) issues **IFRS**, used in many countries, including for the consolidated statements of listed companies in the European Union.',
        'Independent **auditors** (CPAs) examine the statements and give an opinion on whether they are fairly presented. In the US, the **PCAOB**, created by the Sarbanes-Oxley Act of 2002, oversees the auditors of public companies.',
      ],
    },
    { t: 'h', text: 'The conceptual framework' },
    { t: 'p', text: 'The framework explains the purpose of financial reporting and the qualities that make information useful. Standard setters use it to write new rules; accountants use it when no specific rule exists.' },
    {
      t: 'table',
      head: ['Quality', 'Meaning'],
      rows: [
        ['Relevance', 'Information can make a difference to a decision: it helps predict or confirm. Material amounts matter; trivial ones may not.'],
        ['Faithful representation', 'Information shows what really happened: complete, neutral (not slanted) and free from error.'],
        ['Comparability', 'Users can compare companies, and one company over time.'],
        ['Verifiability', 'Independent people would reach similar results.'],
        ['Timeliness', 'Information arrives while it can still influence decisions.'],
        ['Understandability', 'Information is presented clearly for users with reasonable knowledge.'],
      ],
    },
    { t: 'p', text: 'Accountants also rely on a few basic assumptions and principles, commonly taught as:' },
    {
      t: 'table',
      head: ['Idea', 'In one sentence'],
      rows: [
        ['Economic entity', 'The business is accounted for separately from its owners and other businesses.'],
        ['Going concern', 'Unless there is evidence otherwise, assume the business will keep operating.'],
        ['Monetary unit', 'Record transactions in money, ignoring small changes in its purchasing power.'],
        ['Time period', 'Divide the business’s life into periods (months, quarters, years) for reporting.'],
        ['Historical cost', 'Record assets at what they cost when acquired.'],
        ['Revenue recognition', 'Record revenue when it is earned (goods or services delivered), not necessarily when cash is received.'],
        ['Expense recognition (matching)', 'Record expenses in the period they help earn revenue.'],
        ['Full disclosure', 'Report everything a user needs to understand the statements, including in the notes.'],
      ],
    },
    { t: 'h', text: 'Ethics' },
    {
      t: 'p',
      text: 'Financial statements are only useful if people trust them. Accountants face pressure: to meet targets, to earn bonuses, to keep a loan. A common way to think about fraud risk is the **fraud triangle**: pressure, opportunity and rationalization. Good internal controls reduce opportunity; a culture of integrity counters rationalization.',
    },
    {
      t: 'callout',
      tone: 'warn',
      title: 'Case to think about',
      text: 'On December 30, a sales manager asks you to record a $40,000 sale that the customer will only confirm on January 5, so that the team reaches its annual target. Recording it this year would violate revenue recognition and faithful representation. It would also mislead investors and lenders. The ethical course is to record the sale when it is earned, and to escalate the request if the pressure continues.',
    },
  ],
};

const VISUALIZER: VisualizerStep[] = [
  { text: 'Owners invest $20,000 cash for common stock.', assets: 20000 * K, liabilities: 0, equity: 20000 * K, explain: 'Cash (asset) rises; owners’ claim (equity) rises by the same amount.' },
  { text: 'Borrow $5,000 from a bank on a note.', assets: 5000 * K, liabilities: 5000 * K, equity: 0, explain: 'Cash rises and so does what the business owes. Borrowing is not income.' },
  { text: 'Buy teaching supplies for $800 on account.', assets: 800 * K, liabilities: 800 * K, equity: 0, explain: 'Supplies (asset) rise and Accounts Payable (liability) rises.' },
  { text: 'Tutor students and collect $3,500 cash.', assets: 3500 * K, liabilities: 0, equity: 3500 * K, explain: 'Revenue increases equity; the cash received increases assets.' },
  { text: 'Pay $1,200 rent for the month.', assets: -1200 * K, liabilities: 0, equity: -1200 * K, explain: 'An expense decreases equity; cash goes down.' },
  { text: 'Pay $500 of the supplies bill.', assets: -500 * K, liabilities: -500 * K, equity: 0, explain: 'Cash and Accounts Payable both fall. No expense: the supplies were already recorded.' },
  { text: 'Buy a laptop for $1,500 cash.', assets: 0, liabilities: 0, equity: 0, explain: 'One asset (Equipment) replaces another (Cash): total assets do not change.' },
  { text: 'Pay a $600 dividend to the owners.', assets: -600 * K, liabilities: 0, equity: -600 * K, explain: 'Dividends reduce equity and cash. They are a distribution, not an expense.' },
];

const equationLesson: Lesson = {
  id: 'm1.equation',
  moduleId: 'm1',
  kind: 'concept',
  title: 'The accounting equation',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'Everything a business owns was financed by someone: either creditors or owners. That is the **accounting equation**:' },
    { t: 'callout', tone: 'key', title: 'Assets = Liabilities + Stockholders’ equity', text: '**Assets** are resources the business controls that are expected to bring future benefits. **Liabilities** are obligations to outsiders. **Stockholders’ equity** is the owners’ residual claim: assets minus liabilities.' },
    {
      t: 'list',
      items: [
        'Equity increases when owners invest (contributed capital) and when the business earns **revenue**.',
        'Equity decreases when the business incurs **expenses** and when it pays **dividends** to owners.',
        'Net income (revenues − expenses) that is not paid out as dividends accumulates in **retained earnings**.',
      ],
    },
    { t: 'p', text: 'Every transaction keeps the equation in balance. Try it: apply each transaction for Juniper Street Tutoring and watch both sides move together.' },
    { t: 'visualizer', company: 'Juniper Street Tutoring', steps: VISUALIZER },
  ],
};

const workedLesson: Lesson = {
  id: 'm1.worked',
  moduleId: 'm1',
  kind: 'worked_example',
  title: 'Worked example: analysing transactions',
  minutes: 8,
  blocks: [
    { t: 'p', text: 'Riverside Pet Sitting starts business in March. For each transaction, ask: which asset, liability or equity items change, by how much, and in which direction?' },
    {
      t: 'steps',
      steps: [
        { title: 'March 1: owners invest $12,000 cash for stock', body: [{ t: 'equation', rows: [{ label: 'Cash +12,000 / Common stock +12,000', assets: 12000 * K, liabilities: 0, equity: 12000 * K }] }, { t: 'p', text: 'Both sides rise by $12,000.' }] },
        { title: 'March 4: buy pet-care supplies for $900 on account', body: [{ t: 'equation', rows: [{ label: 'Supplies +900 / Accounts payable +900', assets: 900 * K, liabilities: 900 * K, equity: 0 }] }, { t: 'p', text: 'An asset and a liability rise together. No expense yet: the supplies are unused.' }] },
        { title: 'March 15: earn $2,400 from clients, half in cash, half billed', body: [{ t: 'equation', rows: [{ label: 'Cash +1,200, Receivable +1,200 / Revenue +2,400', assets: 2400 * K, liabilities: 0, equity: 2400 * K }] }, { t: 'p', text: 'All $2,400 is earned now. The unpaid half is an asset (accounts receivable).' }] },
        { title: 'March 31: pay $700 wages', body: [{ t: 'equation', rows: [{ label: 'Cash −700 / Wages expense (equity) −700', assets: -700 * K, liabilities: 0, equity: -700 * K }] }, { t: 'p', text: 'Expenses reduce equity.' }] },
        {
          title: 'Totals at March 31',
          body: [
            {
              t: 'equation',
              rows: [
                { label: 'Mar 1', assets: 12000 * K, liabilities: 0, equity: 12000 * K },
                { label: 'Mar 4', assets: 900 * K, liabilities: 900 * K, equity: 0 },
                { label: 'Mar 15', assets: 2400 * K, liabilities: 0, equity: 2400 * K },
                { label: 'Mar 31', assets: -700 * K, liabilities: 0, equity: -700 * K },
              ],
              showTotals: true,
            },
            { t: 'p', text: 'Assets $14,600 = Liabilities $900 + Equity $13,700. Net income so far is $2,400 − $700 = $1,700.' },
          ],
        },
      ],
    },
  ],
};

// ── Exercises ──────────────────────────────────────────────────────

const USERS_POOL: ChoiceQuestion[] = [
  {
    id: 'u1',
    prompt: 'A bank is deciding whether to lend money to a small company. Which question matters most to the bank?',
    choices: [
      { id: 'a', text: 'Will the company be able to repay the loan and interest on time?' },
      { id: 'b', text: 'Which of its products has the highest profit margin?', feedback: 'That is an internal (managerial) question.' },
      { id: 'c', text: 'How much will the stock price rise next year?', feedback: 'That is an investor’s question, and even investors cannot read it from the statements.' },
    ],
    correct: 'a',
    explain: 'Creditors focus on the ability to repay.',
  },
  {
    id: 'u2',
    prompt: 'Which form of business protects its owners’ personal assets from the business’s debts?',
    choices: [
      { id: 'a', text: 'Sole proprietorship', feedback: 'A sole proprietor is personally liable for business debts.' },
      { id: 'b', text: 'General partnership', feedback: 'General partners are generally personally liable.' },
      { id: 'c', text: 'Corporation' },
    ],
    correct: 'c',
    explain: 'Stockholders can lose what they invested but are not personally liable for the corporation’s debts.',
  },
  {
    id: 'u3',
    prompt: 'Which organization sets US GAAP?',
    choices: [
      { id: 'a', text: 'FASB' },
      { id: 'b', text: 'IASB', feedback: 'The IASB issues IFRS, the international standards.' },
      { id: 'c', text: 'PCAOB', feedback: 'The PCAOB oversees auditors of public companies; it does not set accounting standards.' },
    ],
    correct: 'a',
  },
  {
    id: 'u4',
    prompt: 'A business owner pays for a family holiday with personal funds. How does the business record it?',
    choices: [
      { id: 'a', text: 'As a travel expense of the business', feedback: 'Personal spending is not a business expense.' },
      { id: 'b', text: 'It does not record it at all' },
      { id: 'c', text: 'As a reduction of business cash', feedback: 'Business cash was not used.' },
    ],
    correct: 'b',
    explain: 'The economic entity assumption keeps the owner’s personal affairs separate from the business.',
  },
  {
    id: 'u5',
    prompt: 'Why are corporate profits often said to be “taxed twice”?',
    choices: [
      { id: 'a', text: 'The corporation pays income tax, and stockholders pay tax again on dividends they receive.' },
      { id: 'b', text: 'Both the FASB and the SEC charge a tax.', feedback: 'Neither body levies taxes.' },
      { id: 'c', text: 'Revenues and expenses are both taxed.', feedback: 'Tax is on income, not on revenue and expenses separately.' },
    ],
    correct: 'a',
  },
  {
    id: 'u6',
    prompt: 'Who are the primary users that general-purpose financial statements are designed for?',
    choices: [
      { id: 'a', text: 'The company’s managers', feedback: 'Managers can get any internal report they need.' },
      { id: 'b', text: 'Present and potential investors and creditors' },
      { id: 'c', text: 'The company’s auditors', feedback: 'Auditors examine the statements; they are not the intended decision makers.' },
    ],
    correct: 'b',
  },
  {
    id: 'u7',
    prompt: 'An employee who records cash receipts also deposits the cash and reconciles the bank account. Which part of the fraud triangle is strongest here?',
    choices: [
      { id: 'a', text: 'Opportunity' },
      { id: 'b', text: 'Pressure', feedback: 'Nothing here describes financial or personal pressure.' },
      { id: 'c', text: 'Rationalization', feedback: 'Nothing here describes how a person might justify fraud.' },
    ],
    correct: 'a',
    explain: 'One person controlling every step creates the opportunity to steal and hide it. Separating duties reduces it.',
  },
];

const CONCEPTS = [
  { id: 'entity', label: 'Economic entity' },
  { id: 'going', label: 'Going concern' },
  { id: 'monetary', label: 'Monetary unit' },
  { id: 'period', label: 'Time period' },
  { id: 'cost', label: 'Historical cost' },
  { id: 'revenue', label: 'Revenue recognition' },
  { id: 'matching', label: 'Expense recognition (matching)' },
  { id: 'disclosure', label: 'Full disclosure' },
];

const CONCEPT_POOL: ClassifyItem[] = [
  { id: 'c1', text: 'Land bought five years ago for $80,000 is still reported at $80,000, although similar land now sells for $130,000.', correct: 'cost' },
  { id: 'c2', text: 'A caterer records revenue when the wedding is served, not when the deposit was received two months earlier.', correct: 'revenue' },
  { id: 'c3', text: 'The owner’s personal mortgage is not included in the business’s liabilities.', correct: 'entity' },
  { id: 'c4', text: 'A company prepares financial statements every quarter instead of waiting until it closes down.', correct: 'period' },
  { id: 'c5', text: 'Sales commissions are recorded in the same month as the sales that earned them.', correct: 'matching' },
  { id: 'c6', text: 'A pending lawsuit that could cost the company a large amount is described in the notes to the statements.', correct: 'disclosure' },
  { id: 'c7', text: 'Equipment is reported at cost less depreciation rather than at what it would fetch in a forced sale, because the business is expected to keep operating.', correct: 'going' },
  { id: 'c8', text: 'The loyalty and skill of a company’s staff are valuable but are not recorded as assets, because they cannot be measured reliably in money.', correct: 'monetary' },
  { id: 'c9', text: 'A lawn-care company records March fuel costs as March expenses, the month the mowing revenue was earned.', correct: 'matching' },
  { id: 'c10', text: 'A consultant who finishes a project in June records the fee as June revenue, even though the client pays in August.', correct: 'revenue' },
];

const equationExercise = (id: string, stage: 'guided' | 'case', count: number): Exercise => ({
  id,
  moduleId: 'm1',
  stage,
  title: stage === 'guided' ? 'Transaction effects on the equation' : 'Case: a month of transactions',
  summary: stage === 'guided' ? 'Show how each transaction changes assets, liabilities and equity.' : `Analyse ${count} transactions without hints.`,
  version: 1,
  build(seed) {
    const r = rng(seed);
    const company = r.pick(COMPANIES);
    const picks = r.sample(BASIC_TEMPLATES, count);
    const items: EquationItem[] = picks.map((tid, i) => {
      const tx = genTx(tid, r);
      return { id: `t${i + 1}`, text: tx.text, ...equationEffect(tx.lines), explain: tx.analysis };
    });
    return {
      intro: [
        { t: 'p', text: `For **${company}**, enter how each transaction changes total assets, total liabilities and total stockholders’ equity. Use a minus sign for decreases and leave a box empty (or 0) when there is no change.` },
      ],
      spec: { kind: 'equation', items },
      hints:
        stage === 'guided'
          ? [
              'Start by naming the accounts involved, e.g. “Cash” and “Notes Payable”.',
              'Decide whether each one is an asset, a liability or part of equity. Revenues increase equity; expenses and dividends decrease it.',
              'Check your row: the change in assets must equal the change in liabilities plus the change in equity.',
            ]
          : [],
    };
  },
});

export const M1_LESSONS: Lesson[] = [usersLesson, rulesLesson, equationLesson, workedLesson];

export const M1_EXERCISES: Exercise[] = [
  {
    id: 'm1.who-uses',
    moduleId: 'm1',
    stage: 'guided',
    title: 'Users, business forms and standard setters',
    summary: 'Five quick questions on who uses accounting information and how businesses are organized.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const questions = r.sample(USERS_POOL, 5).map((q) => ({ ...q, choices: r.shuffle(q.choices) }));
      return {
        intro: [{ t: 'p', text: 'Choose the best answer for each question.' }],
        spec: { kind: 'choice', questions },
        hints: ['Ask yourself who is making the decision and what they need to know.', 'Look back at the table of business forms in “Accounting, its users and forms of business”.'],
      };
    },
  },
  {
    id: 'm1.concepts',
    moduleId: 'm1',
    stage: 'guided',
    title: 'Which principle applies?',
    summary: 'Match situations to the assumption or principle behind them.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return {
        intro: [{ t: 'p', text: 'Each situation reflects one basic assumption or principle. Choose it.' }],
        spec: { kind: 'classify', categories: CONCEPTS, items: r.sample(CONCEPT_POOL, 6) },
        hints: ['Is the situation about **when** something is recorded (revenue or expense recognition), **how much** (historical cost), or **what** is included (entity, monetary unit, disclosure)?'],
      };
    },
  },
  equationExercise('m1.effects', 'guided', 5),
  equationExercise('m1.case.equation', 'case', 7),
  {
    id: 'm1.case.judgement',
    moduleId: 'm1',
    stage: 'case',
    title: 'Case: judgement and ethics',
    summary: 'Apply the framework and the business forms to new situations.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const questions = r.sample(USERS_POOL, 4).map((q) => ({ ...q, choices: r.shuffle(q.choices) }));
      const items = r.sample(CONCEPT_POOL, 4);
      return {
        intro: [{ t: 'p', text: 'Answer without hints. Each question is worth one point.' }],
        spec: {
          kind: 'choice',
          questions: [
            ...questions,
            ...items.map((it) => ({
              id: `p-${it.id}`,
              prompt: it.text,
              choices: r.shuffle(r.sample(CONCEPTS.filter((c) => c.id !== it.correct), 2).concat(CONCEPTS.filter((c) => c.id === it.correct)).map((c) => ({ id: c.id, text: c.label }))),
              correct: it.correct,
            })),
          ],
        },
        hints: [],
      };
    },
  },
];
