/** Module 13: Statement of cash flows. Original text and examples. */
import { cashFlowStatement, Chart, cr, dr, formatMoney, type ReportEntry } from '@ledgerlab/engine';
import type { ClassifyItem } from '@ledgerlab/grader';
import { CHART_TEMPLATES } from '../coa/charts';
import { rng, type Rng } from './rng';
import type { Exercise, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m);
const signed = (m: number) => (m < 0 ? `(${$(-m)})` : $(m));
const FIRMS = ['Maple Street Dental', 'Ironwood Fitness', 'Clearwater Labs', 'Sunrise Landscaping', 'Northline Couriers', 'Bayside Printing'];

const purposeLesson: Lesson = {
  id: 'm13.purpose',
  moduleId: 'm13',
  kind: 'concept',
  title: 'Purpose and the three activities',
  minutes: 11,
  blocks: [
    { t: 'p', text: 'The **statement of cash flows** explains why cash changed during the period. Net income is measured on the accrual basis; investors and creditors also need to know whether the business generates the cash to pay its bills, invest and pay dividends.' },
    {
      t: 'table',
      head: ['Activity', 'Cash inflows', 'Cash outflows'],
      rows: [
        ['**Operating** (income statement items, current assets and liabilities)', 'Customers, interest and dividends received', 'Suppliers, employees, interest, income taxes'],
        ['**Investing** (long-term assets, investments, loans made)', 'Sale of plant assets and investments, collection of loans made', 'Purchase of plant assets and investments, loans made'],
        ['**Financing** (long-term debt, owners)', 'Issuing stock, borrowing (notes, bonds)', 'Repaying principal, buying treasury stock, paying dividends'],
      ],
    },
    { t: 'callout', tone: 'key', title: 'US GAAP classifications to remember', text: 'Interest paid and received, and dividends received, are **operating**. Dividends paid are **financing**. Significant transactions with no cash (stock issued for land, a note signed for equipment) are disclosed separately as **noncash investing and financing activities**.' },
    { t: 'callout', tone: 'tip', text: 'In LedgerLab, **Reports → Cash flows** builds the statement from your journal with either method, and shows the noncash activities.' },
  ],
};

const indirectLesson: Lesson = {
  id: 'm13.indirect',
  moduleId: 'm13',
  kind: 'concept',
  title: 'Operating activities: the indirect method',
  minutes: 13,
  blocks: [
    { t: 'p', text: 'Start with net income and remove everything that did not move cash in the same amount.' },
    {
      t: 'list',
      ordered: true,
      items: [
        '**Add back noncash expenses**: depreciation, amortization, impairment.',
        '**Remove gains, add back losses** on sales of plant assets and investments (the whole sale proceeds are investing cash).',
        '**Current assets** (receivables, inventory, prepaids): an increase is **subtracted**, a decrease added.',
        '**Current liabilities** (payables, accrued and unearned items): an increase is **added**, a decrease subtracted.',
      ],
    },
    {
      t: 'table',
      head: ['Indirect method', 'Amount'],
      numeric: [1],
      rows: [['Net income', '$48,000'], ['Depreciation expense', '$12,000'], ['Gain on sale of equipment', '($3,000)'], ['Increase in accounts receivable', '($7,500)'], ['Decrease in inventory', '$4,000'], ['Increase in accounts payable', '$2,200'], ['Decrease in salaries payable', '($900)'], ['**Net cash provided by operating activities**', '**$54,800**']],
    },
  ],
};

const directLesson: Lesson = {
  id: 'm13.direct',
  moduleId: 'm13',
  kind: 'concept',
  title: 'Operating activities: the direct method',
  minutes: 11,
  blocks: [
    { t: 'p', text: 'The **direct method** lists the major classes of operating receipts and payments. It gives the same total as the indirect method. The FASB encourages it, but most companies use the indirect method, and a company using the direct method must still show the reconciliation.' },
    {
      t: 'table',
      head: ['Line', 'Computation'],
      rows: [
        ['Cash received from customers', 'Sales − increase in accounts receivable (+ decrease)'],
        ['Cash paid to suppliers', 'Cost of goods sold + increase in inventory − increase in accounts payable'],
        ['Cash paid for operating expenses', 'Expense − increase in accrued liabilities + increase in prepaids (depreciation excluded)'],
        ['Interest and income taxes paid', 'Expense − increase in the related payable'],
      ],
    },
  ],
};

const workedLesson: Lesson = {
  id: 'm13.worked',
  moduleId: 'm13',
  kind: 'worked_example',
  title: 'Worked example: investing and financing from the accounts',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'Ironwood Fitness: Equipment rose from $80,000 to $110,000. During the year equipment costing $20,000 with accumulated depreciation of $14,000 was sold for $9,000. Notes payable fell from $40,000 to $25,000. Common stock rose by $30,000 for cash. Dividends declared and paid: $8,000.' },
    {
      t: 'steps',
      steps: [
        { title: 'Equipment purchased', body: [{ t: 'p', text: 'Beginning $80,000 − cost of equipment sold $20,000 + purchases = $110,000, so purchases = **$50,000** (an investing outflow).' }] },
        { title: 'Equipment sold', body: [{ t: 'p', text: 'Book value $6,000, sold for $9,000: gain $3,000 (deducted in the indirect method). The investing inflow is the full **$9,000**.' }] },
        { title: 'Financing', body: [{ t: 'p', text: 'Repaid notes $15,000; issued stock $30,000; paid dividends $8,000: net cash provided by financing **$7,000**.' }] },
        { title: 'Investing total', body: [{ t: 'p', text: '$9,000 − $50,000 = net cash used in investing **($41,000)**.' }] },
      ],
    },
  ],
};

// ── Generators ─────────────────────────────────────────────────────

const ACTIVITIES = [
  { id: 'operating', label: 'Operating' },
  { id: 'investing', label: 'Investing' },
  { id: 'financing', label: 'Financing' },
  { id: 'noncash', label: 'Noncash (disclosed)' },
];
const ITEMS: ClassifyItem[] = [
  { id: 'a1', text: 'Cash collected from customers', correct: 'operating' },
  { id: 'a2', text: 'Interest paid on a bank loan', correct: 'operating', explain: 'Under US GAAP, interest paid is operating.' },
  { id: 'a3', text: 'Dividends paid to stockholders', correct: 'financing' },
  { id: 'a4', text: 'Dividends received on an investment in another company', correct: 'operating' },
  { id: 'a5', text: 'Purchase of a delivery truck for cash', correct: 'investing' },
  { id: 'a6', text: 'Cash received from selling old equipment', correct: 'investing' },
  { id: 'a7', text: 'Issuing common stock for cash', correct: 'financing' },
  { id: 'a8', text: 'Repaying the principal of a long-term note', correct: 'financing' },
  { id: 'a9', text: 'Issuing common stock in exchange for land', correct: 'noncash', explain: 'No cash: disclosed as a noncash investing and financing activity.' },
  { id: 'a10', text: 'Buying treasury stock', correct: 'financing' },
  { id: 'a11', text: 'Paying salaries to employees', correct: 'operating' },
  { id: 'a12', text: 'Lending money to another company (a note receivable, not a customer)', correct: 'investing' },
  { id: 'a13', text: 'Signing a long-term note for equipment', correct: 'noncash' },
  { id: 'a14', text: 'Paying income taxes', correct: 'operating' },
];

function indirectData(r: Rng) {
  const ni = r.money(10000, 200000, 100);
  const dep = r.money(2000, 40000, 100);
  const gl = r.pick([1, -1]) * r.money(500, 8000, 100);
  const dAR = r.pick([1, -1]) * r.money(500, 20000, 100);
  const dInv = r.pick([1, -1]) * r.money(500, 20000, 100);
  const dPre = r.pick([1, -1]) * r.money(100, 4000, 100);
  const dAP = r.pick([1, -1]) * r.money(500, 15000, 100);
  const dAcc = r.pick([1, -1]) * r.money(100, 5000, 100);
  const op = ni + dep - gl - dAR - dInv - dPre + dAP + dAcc;
  return { ni, dep, gl, dAR, dInv, dPre, dAP, dAcc, op };
}
const chg = (x: number, name: string) => `${name} ${x >= 0 ? 'increased' : 'decreased'} by ${$(Math.abs(x))}`;

/** A small company's year as journal entries, analysed by the engine. */
function ledgerCase(r: Rng): { text: string[]; entries: ReportEntry[] } {
  const e = (date: string, lines: ReportEntry['lines']): ReportEntry => ({ date, entryType: 'standard', lines });
  const stock = r.money(20000, 80000, 1000);
  const truck = r.money(10000, 40000, 500);
  const down = Math.round(truck * r.pick([0.2, 0.3, 0.5]) / 10000) * 10000;
  const billed = r.money(30000, 90000, 100);
  const collected = Math.round(billed * r.int(60, 90) / 100 / 100) * 100;
  const cashSales = r.money(5000, 20000, 100);
  const wages = r.money(8000, 30000, 100);
  const supplies = r.money(1000, 5000, 100);
  const paidSupplies = Math.round(supplies * r.int(40, 90) / 100 / 100) * 100;
  const repay = r.money(1000, Math.max(1000, Math.floor((truck - down) / 100 / 2)), 100);
  const div = r.money(500, 5000, 100);
  const dep = Math.round((truck / 5) / 100) * 100;
  return {
    text: [
      `Issued common stock for ${$(stock)} cash.`,
      `Bought a truck for ${$(truck)}: ${$(down)} cash and a long-term note for the rest.`,
      `Billed customers ${$(billed)} for services; collected ${$(collected)} of it. Cash services ${$(cashSales)}.`,
      `Paid wages of ${$(wages)}.`,
      `Bought supplies on account for ${$(supplies)} (all used by year end); paid ${$(paidSupplies)} of the bill.`,
      `Repaid ${$(repay)} of the note's principal.`,
      `Declared and paid dividends of ${$(div)}.`,
      `Year-end depreciation on the truck: ${$(dep)}.`,
    ],
    entries: [
      e('2026-01-02', [dr('cash', stock), cr('common_stock', stock)]),
      e('2026-01-05', [dr('vehicles', truck), cr('cash', down), cr('notes_payable_lt', truck - down)]),
      e('2026-03-01', [dr('accounts_receivable', billed), cr('service_revenue', billed)]),
      e('2026-04-01', [dr('cash', collected), cr('accounts_receivable', collected)]),
      e('2026-04-15', [dr('cash', cashSales), cr('service_revenue', cashSales)]),
      e('2026-05-01', [dr('wages_expense', wages), cr('cash', wages)]),
      e('2026-06-01', [dr('supplies_expense', supplies), cr('accounts_payable', supplies)]),
      e('2026-07-01', [dr('accounts_payable', paidSupplies), cr('cash', paidSupplies)]),
      e('2026-09-01', [dr('notes_payable_lt', repay), cr('cash', repay)]),
      e('2026-12-15', [dr('dividends', div), cr('cash', div)]),
      { date: '2026-12-31', entryType: 'adjusting', lines: [dr('depreciation_expense', dep), cr('accum_dep_vehicles', dep)] },
    ],
  };
}

let serviceChart: Chart | null = null;
const chart = () => (serviceChart ??= Chart.from(CHART_TEMPLATES.service.accounts));

export const M13_LESSONS: Lesson[] = [purposeLesson, indirectLesson, directLesson, workedLesson];

export const M13_EXERCISES: Exercise[] = [
  {
    id: 'm13.classify',
    moduleId: 'm13',
    stage: 'guided',
    title: 'Classify cash flows',
    summary: 'Operating, investing, financing or noncash?',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Where does each item appear?' }], spec: { kind: 'classify', categories: ACTIVITIES, items: rng(seed).sample(ITEMS, 7) }, hints: ['Long-term assets: investing. Long-term debt and owners: financing. Everything in net income: operating.', 'Interest paid is operating; dividends paid are financing.'] };
    },
  },
  {
    id: 'm13.indirect-calc',
    moduleId: 'm13',
    stage: 'guided',
    title: 'Indirect method',
    summary: 'From net income to operating cash flow.',
    version: 1,
    build(seed) {
      const d = indirectData(rng(seed));
      return {
        intro: [
          { t: 'p', text: `Net income ${$(d.ni)}; depreciation expense ${$(d.dep)}; ${d.gl >= 0 ? `gain on sale of equipment ${$(d.gl)}` : `loss on sale of equipment ${$(-d.gl)}`}.` },
          { t: 'list', items: [chg(d.dAR, 'Accounts receivable'), chg(d.dInv, 'Inventory'), chg(d.dPre, 'Prepaid expenses'), chg(d.dAP, 'Accounts payable'), chg(d.dAcc, 'Accrued liabilities')] },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'wc', label: 'Total of the working-capital adjustments (+ or −)', answer: -d.dAR - d.dInv - d.dPre + d.dAP + d.dAcc, mistakes: [{ value: d.dAR + d.dInv + d.dPre - d.dAP - d.dAcc, message: 'Signs are reversed: an increase in a current asset is subtracted, an increase in a current liability is added.' }] },
            { id: 'op', label: 'Net cash from operating activities (negative if used)', answer: d.op, mistakes: [{ value: d.op + 2 * d.gl, message: `${d.gl >= 0 ? 'Deduct the gain' : 'Add back the loss'}: the sale proceeds are investing cash.` }, { value: d.op - 2 * d.dep, message: 'Depreciation is added back, not subtracted.' }] },
          ],
        },
        hints: ['Net income + depreciation − gains + losses.', 'Current assets: increase → subtract. Current liabilities: increase → add.'],
      };
    },
  },
  {
    id: 'm13.direct-calc',
    moduleId: 'm13',
    stage: 'guided',
    title: 'Direct method',
    summary: 'Cash from customers and paid to suppliers.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const sales = r.money(100000, 800000, 1000);
      const cogs = Math.round(sales * r.int(45, 70) / 100 / 100000) * 100000;
      const dAR = r.pick([1, -1]) * r.money(1000, 30000, 100);
      const dInv = r.pick([1, -1]) * r.money(1000, 30000, 100);
      const dAP = r.pick([1, -1]) * r.money(1000, 25000, 100);
      const taxExp = r.money(5000, 40000, 100);
      const dTaxPay = r.pick([1, -1]) * r.money(200, 4000, 100);
      return {
        intro: [{ t: 'p', text: `Sales ${$(sales)}; cost of goods sold ${$(cogs)}; income tax expense ${$(taxExp)}. ${chg(dAR, 'Accounts receivable')}; ${chg(dInv, 'inventory')}; ${chg(dAP, 'accounts payable (all to suppliers of merchandise)')}; ${chg(dTaxPay, 'income taxes payable')}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'cust', label: 'Cash received from customers', answer: sales - dAR, mistakes: [{ value: sales + dAR, message: 'An increase in receivables means less was collected than sold.' }] },
            { id: 'sup', label: 'Cash paid to suppliers', answer: cogs + dInv - dAP, mistakes: [{ value: cogs - dInv + dAP, message: 'Purchases = COGS + increase in inventory; payments = purchases − increase in payables.' }] },
            { id: 'tax', label: 'Income taxes paid', answer: taxExp - dTaxPay },
          ],
        },
        hints: ['Customers: sales − increase in A/R.', 'Suppliers: COGS + increase in inventory − increase in A/P.', 'Taxes: expense − increase in taxes payable.'],
      };
    },
  },
  {
    id: 'm13.investing',
    moduleId: 'm13',
    stage: 'guided',
    title: 'Investing and financing from account changes',
    summary: 'Reconstruct purchases, proceeds and repayments.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const beg = r.money(50000, 300000, 1000);
      const soldCost = r.money(5000, Math.floor(beg / 100 / 3), 1000);
      const soldAccum = Math.round(soldCost * r.int(30, 90) / 100 / 100) * 100;
      const proceeds = soldCost - soldAccum + r.pick([1, -1]) * r.money(200, 3000, 100);
      const bought = r.money(10000, 150000, 1000);
      const end = beg - soldCost + bought;
      const npBeg = r.money(20000, 100000, 1000);
      const borrowed = r.money(0, 30000, 1000);
      const repaid = r.money(1000, Math.floor(npBeg / 100), 1000);
      const npEnd = npBeg + borrowed - repaid;
      const stock = r.money(0, 50000, 1000);
      const div = r.money(1000, 20000, 500);
      return {
        intro: [{ t: 'p', text: `Equipment went from ${$(beg)} to ${$(end)}. Equipment costing ${$(soldCost)} with accumulated depreciation of ${$(soldAccum)} was sold for ${$(proceeds)}; all other changes were cash purchases. Notes payable went from ${$(npBeg)} to ${$(npEnd)}; new borrowing was ${$(borrowed)}. Common stock issued for cash: ${$(stock)}. Dividends paid: ${$(div)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'buy', label: 'Cash paid for equipment', answer: bought, mistakes: [{ value: end - beg, message: 'The net change hides the cost of the equipment sold: purchases = ending − beginning + cost of equipment sold.' }] },
            { id: 'gl', label: 'Gain (+) or loss (−) on the sale', answer: proceeds - (soldCost - soldAccum) },
            { id: 'inv', label: 'Net cash from investing activities', answer: proceeds - bought, mistakes: [{ value: proceeds - (soldCost - soldAccum) - bought, message: 'Report the full sale proceeds, not the gain or loss.' }] },
            { id: 'fin', label: 'Net cash from financing activities', answer: borrowed - repaid + stock - div },
          ],
        },
        hints: ['Equipment: beginning − cost sold + purchases = ending.', 'Proceeds from a sale are investing cash; the gain or loss is only an adjustment in the indirect method.'],
      };
    },
  },
  {
    id: 'm13.case.ledger',
    moduleId: 'm13',
    stage: 'case',
    title: 'Case: a statement of cash flows from transactions',
    summary: 'All three activities and the noncash disclosure.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x0d95748f);
      const c = ledgerCase(r);
      const cf = cashFlowStatement(chart(), c.entries, { from: '2026-01-01', to: '2026-12-31' });
      return {
        intro: [{ t: 'p', text: `${r.pick(FIRMS)} started business on January 1, 2026. Its transactions for the year:` }, { t: 'list', ordered: true, items: c.text }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'ni', label: 'Net income', answer: cf.netIncome },
            { id: 'op', label: 'Net cash from operating activities', answer: cf.operating.total },
            { id: 'inv', label: 'Net cash from investing activities', answer: cf.investing.total, mistakes: [{ value: cf.investing.total - (cf.noncash[0]?.amount ?? 0), message: 'Only the cash part of the truck purchase is an investing outflow; the note is a noncash activity.' }] },
            { id: 'fin', label: 'Net cash from financing activities', answer: cf.financing.total },
            { id: 'nc', label: 'Noncash investing and financing activity to disclose', answer: cf.noncash.reduce((s, x) => s + x.amount, 0) },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm13.case.analysis',
    moduleId: 'm13',
    stage: 'case',
    title: 'Case: reading a cash flow statement',
    summary: 'Free cash flow and the quality of earnings.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x6c62272e);
      const d = indirectData(r);
      const capex = r.money(5000, 80000, 500);
      const divs = r.money(1000, 30000, 500);
      return {
        intro: [{ t: 'p', text: `Net income ${$(d.ni)}; depreciation ${$(d.dep)}; ${d.gl >= 0 ? `gain on sale of equipment ${$(d.gl)}` : `loss on sale of equipment ${$(-d.gl)}`}; working-capital changes: A/R ${signed(d.dAR)}, inventory ${signed(d.dInv)}, prepaids ${signed(d.dPre)}, A/P ${signed(d.dAP)}, accrued liabilities ${signed(d.dAcc)} (positive = increase). Capital expenditures ${$(capex)}; dividends paid ${$(divs)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'op', label: 'Net cash from operating activities', answer: d.op },
            { id: 'fcf', label: 'Free cash flow (operating cash − capital expenditures − dividends)', answer: d.op - capex - divs },
            { id: 'q', label: 'Operating cash ÷ net income (to 2 decimals)', answer: Math.round((d.op / d.ni) * 100) / 100, tolerance: 0.011, isMoney: false },
          ],
        },
        hints: [],
      };
    },
  },
];
