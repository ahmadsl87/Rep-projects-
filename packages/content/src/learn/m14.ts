/** Module 14: Financial statement analysis. Original text and examples. */
import { formatMoney, horizontal, vertical } from '@ledgerlab/engine';
import type { ChoiceQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import type { Exercise, Lesson } from './types';

const $ = (m: number) => formatMoney(m);
const r2 = (x: number) => Math.round(x * 100) / 100;
const r1 = (x: number) => Math.round(x * 10) / 10;
const FIRMS = ['Harbor Outfitters', 'Pinecrest Hardware', 'Lumen Electronics', 'Prairie Grocers', 'Redwood Furniture', 'Atlas Office Supply'];

const toolsLesson: Lesson = {
  id: 'm14.tools',
  moduleId: 'm14',
  kind: 'concept',
  title: 'Tools of analysis',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Financial statements become meaningful through comparison: with the same company over time, with competitors, and with industry averages.' },
    {
      t: 'table',
      head: ['Tool', 'What it does', 'Example'],
      rows: [
        ['**Horizontal (trend) analysis**', 'Dollar and percent change from a base year', 'Sales grew from $400,000 to $460,000: +$60,000, +15.0%'],
        ['**Vertical (common-size) analysis**', 'Each item as a percent of a base in the same statement (net sales; total assets)', 'Cost of goods sold is 62.0% of net sales'],
        ['**Ratio analysis**', 'Relationships between items', 'Current ratio 2.10 : 1'],
      ],
    },
    { t: 'callout', tone: 'warn', title: 'Limits', text: 'Ratios depend on accounting methods (FIFO vs LIFO, depreciation), estimates and one-time items, and they show symptoms, not causes. A “good” value differs by industry.' },
    { t: 'callout', tone: 'tip', text: 'In LedgerLab, **Reports → Analysis** computes these ratios and a common-size income statement for the open company.' },
  ],
};

const ratiosLesson: Lesson = {
  id: 'm14.ratios',
  moduleId: 'm14',
  kind: 'concept',
  title: 'Liquidity, solvency and profitability ratios',
  minutes: 14,
  blocks: [
    {
      t: 'table',
      head: ['Ratio', 'Formula', 'Measures'],
      rows: [
        ['Current ratio', 'Current assets ÷ current liabilities', 'Short-term debt-paying ability'],
        ['Quick ratio', '(Cash + short-term investments + receivables) ÷ current liabilities', 'Immediate debt-paying ability'],
        ['Receivables turnover', 'Net credit sales ÷ average receivables', 'Collection speed (365 ÷ turnover = days)'],
        ['Inventory turnover', 'Cost of goods sold ÷ average inventory', 'Selling speed (365 ÷ turnover = days)'],
        ['Debt ratio', 'Total liabilities ÷ total assets', 'Share of assets financed by creditors'],
        ['Times interest earned', 'Income before interest and taxes ÷ interest expense', 'Ability to cover interest'],
        ['Gross profit rate', 'Gross profit ÷ net sales', 'Pricing and purchasing'],
        ['Profit margin', 'Net income ÷ net sales', 'Income per sales dollar'],
        ['Asset turnover', 'Net sales ÷ average total assets', 'Efficiency in using assets'],
        ['Return on assets', 'Net income ÷ average total assets', 'Overall profitability'],
        ['Return on common equity', '(Net income − preferred dividends) ÷ average common equity', 'Return to owners'],
        ['Earnings per share', '(Net income − preferred dividends) ÷ weighted-average shares', 'Income per common share'],
        ['Price-earnings ratio', 'Market price per share ÷ EPS', 'Market expectations'],
        ['Dividend yield', 'Dividends per share ÷ market price per share', 'Cash return to stockholders'],
      ],
    },
    { t: 'p', text: '**Return on assets = profit margin × asset turnover.** A company can earn a good return with thin margins and fast turnover (a grocery chain) or high margins and slow turnover (a jeweller).' },
  ],
};

const workedLesson: Lesson = {
  id: 'm14.worked',
  moduleId: 'm14',
  kind: 'worked_example',
  title: 'Worked example: two years compared',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Pinecrest Hardware (amounts in thousands): net sales $460 (last year $400); cost of goods sold $285 ($240); net income $27.6 ($28). Current assets $210, current liabilities $100. Average total assets $300.' },
    {
      t: 'steps',
      steps: [
        { title: 'Horizontal', body: [{ t: 'p', text: 'Sales +15.0%; cost of goods sold +18.75%; net income −1.4%. Costs grew faster than sales.' }] },
        { title: 'Vertical', body: [{ t: 'p', text: 'Gross profit rate fell from 40.0% to 38.0% of sales; profit margin from 7.0% to 6.0%.' }] },
        { title: 'Ratios', body: [{ t: 'p', text: 'Current ratio 210 ÷ 100 = **2.10 : 1**. Asset turnover 460 ÷ 300 = **1.53 times**. Return on assets 27.6 ÷ 300 = **9.2%** (= 6.0% margin × 1.53 turnover).' }] },
        { title: 'Conclusion', body: [{ t: 'p', text: 'Liquidity is comfortable; profitability is slipping because of lower gross margins, not lower sales. The analyst would ask why: price competition, a change in product mix, or rising supplier costs.' }] },
      ],
    },
  ],
};

function company(r: Rng) {
  const sales = r.money(200000, 2000000, 1000);
  const cogs = Math.round((sales * r.int(50, 72)) / 100 / 100000) * 100000;
  const opex = Math.round((sales * r.int(12, 30)) / 100 / 100000) * 100000;
  const interest = r.money(1000, 40000, 500);
  const ebt = sales - cogs - opex - interest;
  const tax = Math.max(0, Math.round((ebt * 0.25) / 100) * 100);
  const ni = ebt - tax;
  const cash = r.money(10000, 150000, 500);
  const ar = r.money(20000, 250000, 500);
  const inv = r.money(30000, 400000, 500);
  const prepaid = r.money(1000, 20000, 500);
  const ca = cash + ar + inv + prepaid;
  const cl = Math.round((ca / (r.int(110, 300) / 100)) / 10000) * 10000;
  const nca = r.money(100000, 1500000, 1000);
  const ta = ca + nca;
  const ltd = Math.round(((ta - cl) * r.int(10, 50)) / 100 / 10000) * 10000;
  const eq = ta - cl - ltd;
  const begTA = Math.round((ta * r.int(85, 105)) / 100 / 10000) * 10000;
  const begEq = Math.round((eq * r.int(85, 105)) / 100 / 10000) * 10000;
  const begAR = Math.round((ar * r.int(80, 120)) / 100 / 10000) * 10000;
  const begInv = Math.round((inv * r.int(80, 120)) / 100 / 10000) * 10000;
  return { sales, cogs, opex, interest, ni, cash, ar, inv, prepaid, ca, cl, ta, ltd, eq, begTA, begEq, begAR, begInv, name: r.pick(FIRMS) };
}

const CHOICES: ChoiceQuestion[] = [
  { id: 'c1', prompt: 'A company’s current ratio is 2.5 but its quick ratio is 0.6. What is the most likely explanation?', choices: [{ id: 'a', text: 'Most current assets are inventory' }, { id: 'b', text: 'It has too much cash' }, { id: 'c', text: 'Its long-term debt is high' }], correct: 'a', explain: 'The quick ratio excludes inventory and prepaids.' },
  { id: 'c2', prompt: 'Receivables turnover fell from 12 to 8 times. What does this suggest?', choices: [{ id: 'a', text: 'Customers are taking longer to pay' }, { id: 'b', text: 'Collections have sped up' }, { id: 'c', text: 'Sales have increased' }], correct: 'a', explain: 'The average collection period rose from about 30 to about 46 days.' },
  { id: 'c3', prompt: 'Which ratio best measures a company’s ability to pay interest on its debt?', choices: [{ id: 'a', text: 'Times interest earned' }, { id: 'b', text: 'Current ratio' }, { id: 'c', text: 'Gross profit rate' }], correct: 'a' },
  { id: 'c4', prompt: 'Profit margin is 4% and asset turnover is 2.5 times. What is the return on assets?', choices: [{ id: 'a', text: '10%' }, { id: 'b', text: '6.5%' }, { id: 'c', text: '1.6%' }], correct: 'a', explain: 'ROA = profit margin × asset turnover.' },
  { id: 'c5', prompt: 'In a common-size balance sheet, each item is expressed as a percent of…', choices: [{ id: 'a', text: 'Total assets' }, { id: 'b', text: 'Net sales' }, { id: 'c', text: 'The same item in the base year' }], correct: 'a' },
  { id: 'c6', prompt: 'During rising prices, a company using LIFO will (compared with FIFO) report a…', choices: [{ id: 'a', text: 'Higher inventory turnover' }, { id: 'b', text: 'Higher current ratio' }, { id: 'c', text: 'Higher gross profit rate' }], correct: 'a', explain: 'Higher cost of goods sold over a lower inventory balance.' },
  { id: 'c7', prompt: 'A company with a debt ratio of 80% is…', choices: [{ id: 'a', text: 'Financed mostly by creditors, so riskier for lenders' }, { id: 'b', text: 'Financed mostly by stockholders' }, { id: 'c', text: 'Highly liquid' }], correct: 'a' },
];

export const M14_LESSONS: Lesson[] = [toolsLesson, ratiosLesson, workedLesson];

export const M14_EXERCISES: Exercise[] = [
  {
    id: 'm14.trend',
    moduleId: 'm14',
    stage: 'guided',
    title: 'Horizontal and vertical analysis',
    summary: 'Percent changes and common-size percentages.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const s1 = r.money(200000, 900000, 1000);
      const s2 = Math.round((s1 * r.int(85, 130)) / 100 / 100000) * 100000;
      const c2 = Math.round((s2 * r.int(50, 70)) / 100 / 100000) * 100000;
      const n2 = Math.round((s2 * r.int(3, 15)) / 100 / 10000) * 10000;
      const h = horizontal(s2, s1);
      return {
        intro: [{ t: 'p', text: `Net sales were ${$(s1)} last year and ${$(s2)} this year. This year cost of goods sold was ${$(c2)} and net income ${$(n2)}. Give percentages to one decimal.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'chg', label: 'Dollar change in net sales', answer: h.change },
            { id: 'pct', label: 'Percent change in net sales', answer: h.percent as number, tolerance: 0.11, isMoney: false, mistakes: [{ value: r1(((s2 - s1) / s2) * 100), message: 'Divide by the base (earlier) year, not the current year.' }] },
            { id: 'cogs', label: 'Cost of goods sold as a percent of net sales', answer: vertical(c2, s2) as number, tolerance: 0.11, isMoney: false },
            { id: 'pm', label: 'Net income as a percent of net sales', answer: vertical(n2, s2) as number, tolerance: 0.11, isMoney: false },
          ],
        },
        hints: ['Percent change = (current − base) ÷ base.', 'Common-size: item ÷ net sales.'],
      };
    },
  },
  {
    id: 'm14.liquidity',
    moduleId: 'm14',
    stage: 'guided',
    title: 'Liquidity and activity ratios',
    summary: 'Current, quick, receivables and inventory turnover.',
    version: 1,
    build(seed) {
      const c = company(rng(seed));
      const arT = c.sales / ((c.ar + c.begAR) / 2);
      return {
        intro: [{ t: 'p', text: `${c.name}: cash ${$(c.cash)}, accounts receivable ${$(c.ar)} (beginning ${$(c.begAR)}), inventory ${$(c.inv)} (beginning ${$(c.begInv)}), prepaid expenses ${$(c.prepaid)}, current liabilities ${$(c.cl)}. Net sales (all on credit) ${$(c.sales)}; cost of goods sold ${$(c.cogs)}. Ratios to 2 decimals; days to 1 decimal (365-day year).` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'cur', label: 'Current ratio', answer: r2(c.ca / c.cl), tolerance: 0.011, isMoney: false },
            { id: 'quick', label: 'Quick ratio', answer: r2((c.cash + c.ar) / c.cl), tolerance: 0.011, isMoney: false, mistakes: [{ value: r2((c.ca - c.prepaid) / c.cl), message: 'Exclude inventory as well as prepaid expenses.' }] },
            { id: 'art', label: 'Receivables turnover', answer: r2(arT), tolerance: 0.011, isMoney: false, mistakes: [{ value: r2(c.sales / c.ar), message: 'Use average receivables: (beginning + ending) ÷ 2.' }] },
            { id: 'dso', label: 'Average collection period (days)', answer: r1(365 / arT), tolerance: 0.25, isMoney: false },
            { id: 'invt', label: 'Inventory turnover', answer: r2(c.cogs / ((c.inv + c.begInv) / 2)), tolerance: 0.011, isMoney: false, mistakes: [{ value: r2(c.sales / ((c.inv + c.begInv) / 2)), message: 'Use cost of goods sold, not sales: inventory is carried at cost.' }] },
          ],
        },
        hints: ['Quick assets = cash + short-term investments + receivables.', 'Turnover uses the average of beginning and ending balances.'],
      };
    },
  },
  {
    id: 'm14.profitability',
    moduleId: 'm14',
    stage: 'guided',
    title: 'Profitability and solvency ratios',
    summary: 'Margins, returns, debt and interest coverage.',
    version: 1,
    build(seed) {
      const c = company(rng(seed));
      const avgTA = (c.ta + c.begTA) / 2;
      const ebit = c.sales - c.cogs - c.opex;
      return {
        intro: [{ t: 'p', text: `${c.name}: net sales ${$(c.sales)}; cost of goods sold ${$(c.cogs)}; operating expenses ${$(c.opex)}; interest expense ${$(c.interest)}; net income ${$(c.ni)}. Total assets ${$(c.ta)} (beginning ${$(c.begTA)}); total liabilities ${$(c.cl + c.ltd)}; stockholders’ equity ${$(c.eq)} (beginning ${$(c.begEq)}). Percentages to one decimal; ratios to two.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'gp', label: 'Gross profit rate (%)', answer: r1(((c.sales - c.cogs) / c.sales) * 100), tolerance: 0.11, isMoney: false },
            { id: 'pm', label: 'Profit margin (%)', answer: r1((c.ni / c.sales) * 100), tolerance: 0.11, isMoney: false },
            { id: 'roa', label: 'Return on assets (%)', answer: r1((c.ni / avgTA) * 100), tolerance: 0.11, isMoney: false, mistakes: [{ value: r1((c.ni / c.ta) * 100), message: 'Use average total assets.' }] },
            { id: 'roe', label: 'Return on common stockholders’ equity (%)', answer: r1((c.ni / ((c.eq + c.begEq) / 2)) * 100), tolerance: 0.11, isMoney: false },
            { id: 'debt', label: 'Debt ratio (%)', answer: r1(((c.cl + c.ltd) / c.ta) * 100), tolerance: 0.11, isMoney: false },
            { id: 'tie', label: 'Times interest earned', answer: r2(ebit / c.interest), tolerance: 0.011, isMoney: false, mistakes: [{ value: r2(c.ni / c.interest), message: 'Use income before interest and taxes.' }] },
          ],
        },
        hints: ['Averages: (beginning + ending) ÷ 2.', 'Times interest earned = (net income + interest + taxes) ÷ interest expense.'],
      };
    },
  },
  {
    id: 'm14.interpret',
    moduleId: 'm14',
    stage: 'guided',
    title: 'Interpreting ratios',
    summary: 'What the numbers suggest.',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Choose the best answer.' }], spec: { kind: 'choice', questions: rng(seed).sample(CHOICES, 5) }, hints: ['Think about what is in the numerator and denominator of each ratio.'] };
    },
  },
  {
    id: 'm14.case.compare',
    moduleId: 'm14',
    stage: 'case',
    title: 'Case: comparing two companies',
    summary: 'Which is more liquid, more profitable, more leveraged?',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x1f83d9ab);
      const a = company(r);
      const b = company(r);
      const roa = (c: typeof a) => r1((c.ni / ((c.ta + c.begTA) / 2)) * 100);
      return {
        intro: [
          { t: 'table', head: ['', 'Company A', 'Company B'], numeric: [1, 2], rows: [['Net sales', $(a.sales), $(b.sales)], ['Net income', $(a.ni), $(b.ni)], ['Current assets', $(a.ca), $(b.ca)], ['Current liabilities', $(a.cl), $(b.cl)], ['Total assets (end)', $(a.ta), $(b.ta)], ['Total assets (beginning)', $(a.begTA), $(b.begTA)], ['Total liabilities', $(a.cl + a.ltd), $(b.cl + b.ltd)]] },
          { t: 'p', text: 'Percentages to one decimal; ratios to two.' },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'ca', label: 'Company A current ratio', answer: r2(a.ca / a.cl), tolerance: 0.011, isMoney: false },
            { id: 'cb', label: 'Company B current ratio', answer: r2(b.ca / b.cl), tolerance: 0.011, isMoney: false },
            { id: 'ra', label: 'Company A return on assets (%)', answer: roa(a), tolerance: 0.11, isMoney: false },
            { id: 'rb', label: 'Company B return on assets (%)', answer: roa(b), tolerance: 0.11, isMoney: false },
            { id: 'da', label: 'Company A debt ratio (%)', answer: r1(((a.cl + a.ltd) / a.ta) * 100), tolerance: 0.11, isMoney: false },
            { id: 'db', label: 'Company B debt ratio (%)', answer: r1(((b.cl + b.ltd) / b.ta) * 100), tolerance: 0.11, isMoney: false },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm14.case.market',
    moduleId: 'm14',
    stage: 'case',
    title: 'Case: stockholder ratios',
    summary: 'EPS, price-earnings ratio, payout and dividend yield.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x5be0cd17);
      const ni = r.money(100000, 3000000, 1000);
      const pref = r.pick([0, Math.round((ni * r.int(5, 40)) / 100 / 100000) * 100000]);
      const shares = r.int(20, 400) * 1000;
      const eps = Math.round((ni - pref) / shares);
      const price = Math.round(eps * r.int(8, 30) / 100) * 100 || 100;
      const dps = Math.round(eps * r.int(10, 60) / 100 / 5) * 5;
      return {
        intro: [{ t: 'p', text: `Net income ${$(ni)}; preferred dividends ${$(pref)}; ${shares.toLocaleString('en-US')} weighted-average common shares (unchanged during the year); market price ${$(price)} a share; common dividends ${$(dps)} a share. Use EPS rounded to the cent. Ratios to two decimals; percentages to one.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'eps', label: 'Earnings per share', answer: eps, tolerance: 1, mistakes: [{ value: Math.round(ni / shares), message: 'Subtract preferred dividends first.' }] },
            { id: 'pe', label: 'Price-earnings ratio', answer: r2(price / eps), tolerance: 0.011, isMoney: false },
            { id: 'payout', label: 'Payout ratio (%): dividends per share ÷ EPS', answer: r1((dps / eps) * 100), tolerance: 0.11, isMoney: false },
            { id: 'yield', label: 'Dividend yield (%)', answer: r1((dps / price) * 100), tolerance: 0.11, isMoney: false },
          ],
        },
        hints: [],
      };
    },
  },
];
