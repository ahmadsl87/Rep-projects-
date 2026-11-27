/** Module 6: Merchandising activities. Original text and examples. */
import { discountFor, divRound, formatMoney, parseTerms } from '@ledgerlab/engine';
import type { ClassifyItem, KeyLine, NumericQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m).replace(/\.00$/, '');
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });

const SHOPS = ['Brightside Bicycles', 'Copper Kettle Kitchenware', 'Northwind Outdoor Gear', 'Paper Lantern Stationery', 'Harbor Light Lamps'];
const VENDORS = ['Gearworks Supply', 'Atlas Wholesale', 'Meridian Distributors', 'Bluestone Trading'];
const CUSTOMERS = ['Trailhead Rentals', 'Oakridge School', 'Sunset Cafe', 'Lakeside Clinic'];

const cycleLesson: Lesson = {
  id: 'm6.cycle',
  moduleId: 'm6',
  kind: 'concept',
  title: 'Merchandising companies and inventory systems',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'A **merchandising company** buys goods and resells them. Its main expense is the **cost of goods sold (COGS)**: what the goods it sold cost. Revenue minus cost of goods sold is **gross profit**, the amount available to cover operating expenses.' },
    { t: 'p', text: 'Operating cycle: cash → buy inventory → sell on account → collect cash. Unsold goods at the end of a period are an asset, **Merchandise Inventory**.' },
    {
      t: 'table',
      head: ['', 'Perpetual system', 'Periodic system'],
      rows: [
        ['Purchases recorded in', 'Merchandise Inventory', 'Purchases'],
        ['Cost of each sale', 'Recorded at the time of sale (Dr COGS, Cr Inventory)', 'Not recorded until period end'],
        ['Inventory balance', 'Always up to date', 'Known only after a physical count'],
        ['Cost of goods sold', 'Running balance in COGS', 'Beginning inventory + net purchases + freight-in − ending inventory'],
      ],
    },
    { t: 'callout', tone: 'tip', text: 'Barcode scanners and accounting software made the perpetual system the norm. A physical count is still taken at least once a year to find **shrinkage** (theft, breakage, errors).' },
  ],
};

const purchasesLesson: Lesson = {
  id: 'm6.purchases',
  moduleId: 'm6',
  kind: 'concept',
  title: 'Purchases: freight, returns and discounts',
  minutes: 12,
  blocks: [
    { t: 'h', text: 'Purchase on account (perpetual)' },
    { t: 'entry', date: 'Mar 2', lines: [{ account: 'Merchandise Inventory', debit: 2000 * K }, { account: 'Accounts Payable', credit: 2000 * K }], memo: '100 helmets at $20, terms 2/10, n/30.' },
    { t: 'h', text: 'Who pays the freight?' },
    {
      t: 'table',
      head: ['Term', 'Ownership passes', 'Buyer’s freight is'],
      rows: [
        ['FOB shipping point', 'When the goods leave the seller', 'Part of the cost of the inventory (perpetual) or Freight-in (periodic)'],
        ['FOB destination', 'When the goods reach the buyer', 'Not the buyer’s cost; the seller records Delivery Expense'],
      ],
    },
    { t: 'h', text: 'Returns and allowances' },
    { t: 'p', text: 'Returning goods reduces both what is owed and the inventory: debit Accounts Payable, credit Merchandise Inventory (periodic: credit **Purchase Returns and Allowances**).' },
    { t: 'h', text: 'Purchase discounts' },
    { t: 'callout', tone: 'key', title: '2/10, n/30', text: 'Take a 2% discount if you pay within 10 days of the invoice; otherwise the full amount is due in 30 days. The discount applies to the merchandise, net of returns, not to freight.' },
    { t: 'entry', date: 'Mar 10', lines: [{ account: 'Accounts Payable', debit: 1800 * K }, { account: 'Cash', credit: 1764 * K }, { account: 'Merchandise Inventory', credit: 36 * K }], memo: 'Paid the $1,800 balance within 10 days: 2% discount $36 reduces the cost of the goods.' },
    { t: 'p', text: 'In a periodic system the $36 is credited to **Purchase Discounts**, a contra cost-of-goods-sold account.' },
  ],
};

const salesLesson: Lesson = {
  id: 'm6.sales',
  moduleId: 'm6',
  kind: 'concept',
  title: 'Sales, returns, discounts and gross profit',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'In a perpetual system every sale needs **two entries**: one at selling price (the revenue) and one at cost (the goods that left).' },
    { t: 'entry', date: 'Mar 12', lines: [{ account: 'Accounts Receivable', debit: 2000 * K }, { account: 'Sales Revenue', credit: 2000 * K }], memo: '50 helmets at $40.' },
    { t: 'entry', date: 'Mar 12', lines: [{ account: 'Cost of Goods Sold', debit: 1000 * K }, { account: 'Merchandise Inventory', credit: 1000 * K }], memo: '50 helmets at a cost of $20.' },
    { t: 'p', text: '**Sales Returns and Allowances** and **Sales Discounts** are contra-revenue accounts: they keep gross sales visible while reducing revenue. If returned goods can be resold, they go back into inventory at their cost.' },
    {
      t: 'table',
      head: ['Multi-step income statement', 'Amount'],
      numeric: [1],
      rows: [['Sales revenue', '$2,000'], ['Less: sales returns and allowances', '($200)'], ['Less: sales discounts', '($36)'], ['**Net sales**', '**$1,764**'], ['Cost of goods sold', '($900)'], ['**Gross profit**', '**$864**']],
    },
    { t: 'callout', tone: 'key', title: 'Gross profit percentage', text: 'Gross profit ÷ net sales. Here $864 ÷ $1,764 = 49.0%: each dollar of net sales leaves about 49 cents to cover operating expenses and profit.' },
  ],
};

const periodicLesson: Lesson = {
  id: 'm6.periodic',
  moduleId: 'm6',
  kind: 'concept',
  title: 'The periodic system and cost of goods sold',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'Under a periodic system, purchases accumulate in separate accounts and cost of goods sold is calculated at the end of the period:' },
    {
      t: 'table',
      head: ['', 'Amount'],
      numeric: [1],
      rows: [
        ['Beginning inventory', '$500'],
        ['Purchases', '$2,000'],
        ['Less: purchase returns and allowances', '($200)'],
        ['Less: purchase discounts', '($36)'],
        ['**Net purchases**', '**$1,764**'],
        ['Add: freight-in', '$50'],
        ['**Cost of goods available for sale**', '**$2,314**'],
        ['Less: ending inventory (physical count)', '($900)'],
        ['**Cost of goods sold**', '**$1,414**'],
      ],
    },
    { t: 'p', text: 'At period end an entry replaces beginning inventory with the counted ending inventory and moves the purchase accounts into Cost of Goods Sold. In LedgerLab, the Inventory page of a periodic company calculates it for you.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm6.worked',
  moduleId: 'm6',
  kind: 'worked_example',
  title: 'Worked example: from bill to receipt with business forms',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'In a merchandiser company file, use **Vendors → New bill**, **Customers → New invoice**, and the payment and return forms. Turn on **Show me the entry** to see each form’s journal entry before you post it.' },
    {
      t: 'steps',
      steps: [
        { title: 'Bill: 100 units at $20, freight $50 FOB shipping point', body: [{ t: 'entry', lines: [{ account: 'Merchandise Inventory', debit: 2050 * K }, { account: 'Accounts Payable', credit: 2050 * K }] }, { t: 'p', text: 'Freight is part of the cost: each unit now costs $20.50.' }] },
        { title: 'Vendor credit: 10 units returned at $20', body: [{ t: 'entry', lines: [{ account: 'Accounts Payable', debit: 200 * K }, { account: 'Merchandise Inventory', credit: 200 * K }] }] },
        { title: 'Payment within 10 days', body: [{ t: 'p', text: 'Balance owed $1,850, of which $50 is freight. Discount: 2% × $1,800 = $36.' }, { t: 'entry', lines: [{ account: 'Accounts Payable', debit: 1850 * K }, { account: 'Cash', credit: 1814 * K }, { account: 'Merchandise Inventory', credit: 36 * K }] }] },
        { title: 'Invoice: 50 units at $40', body: [{ t: 'p', text: '90 units on hand cost $1,814 (FIFO, one lot), so 50 units cost $1,814 × 50/90 = $1,007.78.' }, { t: 'entry', lines: [{ account: 'Accounts Receivable', debit: 2000 * K }, { account: 'Cost of Goods Sold', debit: 100778 }, { account: 'Sales Revenue', credit: 2000 * K }, { account: 'Merchandise Inventory', credit: 100778 }] }] },
      ],
    },
  ],
};

// ── Exercises ──────────────────────────────────────────────────────

const PARTIES = [
  { id: 'buyer', label: 'Buyer' },
  { id: 'seller', label: 'Seller' },
];

const FOB_POOL: ClassifyItem[] = [
  { id: 'f1', text: 'FOB shipping point: who pays the freight?', correct: 'buyer' },
  { id: 'f2', text: 'FOB destination: who pays the freight?', correct: 'seller' },
  { id: 'f3', text: 'FOB shipping point: who owns the goods while they are on the truck?', correct: 'buyer', explain: 'Ownership passes when the goods leave the seller.' },
  { id: 'f4', text: 'FOB destination: who owns the goods while they are on the truck?', correct: 'seller' },
  { id: 'f5', text: 'FOB destination: who records Delivery Expense for the shipment?', correct: 'seller' },
  { id: 'f6', text: 'FOB shipping point: whose inventory cost includes the freight?', correct: 'buyer' },
  { id: 'f7', text: 'FOB shipping point: goods are in transit at year end. Whose inventory includes them?', correct: 'buyer' },
  { id: 'f8', text: 'FOB destination: goods are in transit at year end. Whose inventory includes them?', correct: 'seller' },
];

interface Cycle {
  shop: string;
  vendor: string;
  customer: string;
  units: number;
  cost: number;
  price: number;
  returned: number;
  sold: number;
  custReturned: number;
  freight: number;
  dates: { bill: string; ret: string; pay: string; sale: string; cret: string; rcpt: string };
}

function cycle(r: Rng): Cycle {
  const units = r.pick([40, 50, 60, 80, 100, 120]);
  const cost = r.money(10, 60, 1);
  const markup = r.pick([1.5, 1.6, 1.8, 2]);
  return {
    shop: r.pick(SHOPS),
    vendor: r.pick(VENDORS),
    customer: r.pick(CUSTOMERS),
    units,
    cost,
    price: Math.round((cost * markup) / 100) * 100,
    returned: r.pick([2, 4, 5, 10]),
    sold: Math.floor(units / 2),
    custReturned: r.pick([1, 2, 3]),
    freight: r.money(30, 200, 10),
    dates: { bill: '2026-05-02', ret: '2026-05-04', pay: '2026-05-11', sale: '2026-05-14', cret: '2026-05-16', rcpt: '2026-05-23' },
  };
}

/** Perpetual journal tasks (all goods still on hand when the vendor is paid, so the discount goes entirely to Inventory). */
function perpetualTasks(c: Cycle): JournalTask[] {
  const t = parseTerms('2/10, n/30');
  const merch = c.units * c.cost;
  const ret = c.returned * c.cost;
  const disc = discountFor(merch - ret, c.dates.bill, c.dates.pay, t);
  const owed = merch - ret;
  const sale = c.sold * c.price;
  const saleCost = divRound((merch - ret - disc) * c.sold, c.units - c.returned);
  const cretAmt = c.custReturned * c.price;
  const cretCost = divRound(saleCost * c.custReturned, c.sold);
  const rcptDisc = discountFor(sale - cretAmt, c.dates.sale, c.dates.rcpt, t);
  return [
    { id: 'p1', date: c.dates.bill, prompt: `Bought ${c.units} units from ${c.vendor} at ${$(c.cost)} each, terms 2/10, n/30, FOB destination.`, key: { lines: [dr('merchandise_inventory', merch, 'Perpetual: purchases go straight into Merchandise Inventory.'), cr('accounts_payable', merch)] } },
    { id: 'p2', date: c.dates.ret, prompt: `Returned ${c.returned} damaged units to ${c.vendor}.`, key: { lines: [dr('accounts_payable', ret, 'Less is owed to the vendor.'), cr('merchandise_inventory', ret, 'The goods left the company’s inventory.')] } },
    {
      id: 'p3',
      date: c.dates.pay,
      prompt: `Paid ${c.vendor} the balance owed, within the discount period.`,
      key: {
        lines: [dr('accounts_payable', owed), cr('cash', owed - disc), cr('merchandise_inventory', disc, 'Perpetual: a purchase discount lowers the cost of the goods bought.')],
        commonMistakes: [{ accountId: 'cash', amount: owed, message: 'Take the 2% discount: payment is within 10 days.' }, { accountId: 'cash', amount: merch - divRound(merch * 200, 10000), message: 'Compute the discount on the balance after the return.' }],
      },
    },
    {
      id: 'p4',
      date: c.dates.sale,
      prompt: `Sold ${c.sold} units to ${c.customer} at ${$(c.price)} each, terms 2/10, n/30. The goods cost ${$(saleCost)} in total.`,
      key: { lines: [dr('accounts_receivable', sale), dr('cogs', saleCost, 'Perpetual: record the cost of the goods that left at the same time as the sale.'), cr('sales_revenue', sale), cr('merchandise_inventory', saleCost)] },
    },
    {
      id: 'p5',
      date: c.dates.cret,
      prompt: `${c.customer} returned ${c.custReturned} units (they can be resold; their cost was ${$(cretCost)}).`,
      key: { lines: [dr('sales_returns', cretAmt, 'Use the contra-revenue account so gross sales stay visible.'), dr('merchandise_inventory', cretCost, 'The goods are back in stock at their cost.'), cr('accounts_receivable', cretAmt), cr('cogs', cretCost)] },
    },
    {
      id: 'p6',
      date: c.dates.rcpt,
      prompt: `Received payment in full from ${c.customer} within the discount period.`,
      key: { lines: [dr('cash', sale - cretAmt - rcptDisc), dr('sales_discounts', rcptDisc, 'The discount the customer took is a contra-revenue amount.'), cr('accounts_receivable', sale - cretAmt)] },
    },
  ];
}

function periodicTasks(c: Cycle): JournalTask[] {
  const t = parseTerms('2/10, n/30');
  const merch = c.units * c.cost;
  const ret = c.returned * c.cost;
  const disc = discountFor(merch - ret, c.dates.bill, c.dates.pay, t);
  const sale = c.sold * c.price;
  return [
    { id: 'q1', date: c.dates.bill, prompt: `Bought ${c.units} units at ${$(c.cost)} each on account, 2/10, n/30, FOB shipping point; the vendor added freight of ${$(c.freight)} to the bill.`, key: { lines: [dr('purchases', merch, 'Periodic: merchandise bought goes to Purchases.'), dr('freight_in', c.freight, 'FOB shipping point: the buyer pays the freight; periodic: Freight-in.'), cr('accounts_payable', merch + c.freight)] } },
    { id: 'q2', date: c.dates.ret, prompt: `Returned ${c.returned} units to the vendor for credit.`, key: { lines: [dr('accounts_payable', ret), cr('purchase_returns', ret, 'Periodic: returns are kept in a contra account.')] } },
    { id: 'q3', date: c.dates.pay, prompt: `Paid the vendor in full within the discount period (no discount on freight).`, key: { lines: [dr('accounts_payable', merch - ret + c.freight), cr('cash', merch - ret + c.freight - disc), cr('purchase_discounts', disc, 'Periodic: discounts go to Purchase Discounts.')] } },
    { id: 'q4', date: c.dates.sale, prompt: `Sold ${c.sold} units at ${$(c.price)} each on account.`, key: { lines: [dr('accounts_receivable', sale), cr('sales_revenue', sale, 'Periodic: no cost-of-goods-sold entry at the time of sale.')] } },
  ];
}

function grossProfitQuestions(r: Rng): { intro: string[]; questions: NumericQuestion[] } {
  const sales = r.money(40000, 120000, 500);
  const returns = r.money(500, 3000, 50);
  const discounts = r.money(200, 1500, 10);
  const beginning = r.money(5000, 20000, 100);
  const purchases = r.money(20000, Math.floor(sales / 100 * 0.6), 500);
  const pReturns = r.money(200, 1500, 50);
  const pDiscounts = r.money(100, 800, 10);
  const freight = r.money(300, 2000, 50);
  const ending = r.money(4000, 18000, 100);
  const netSales = sales - returns - discounts;
  const cogs = beginning + purchases - pReturns - pDiscounts + freight - ending;
  const gp = netSales - cogs;
  return {
    intro: [
      `Sales revenue ${$(sales)}; sales returns and allowances ${$(returns)}; sales discounts ${$(discounts)}.`,
      `Beginning inventory ${$(beginning)}; purchases ${$(purchases)}; purchase returns ${$(pReturns)}; purchase discounts ${$(pDiscounts)}; freight-in ${$(freight)}.`,
      `Ending inventory (physical count) ${$(ending)}.`,
    ],
    questions: [
      { id: 'ns', label: 'Net sales', answer: netSales, mistakes: [{ value: sales, message: 'Subtract returns and discounts.' }] },
      { id: 'cogs', label: 'Cost of goods sold', answer: cogs, mistakes: [{ value: cogs - freight, message: 'Freight-in is part of the cost of goods.' }, { value: cogs + ending - beginning, message: 'Start from beginning inventory and subtract ending inventory.' }] },
      { id: 'gp', label: 'Gross profit', answer: gp },
      { id: 'pct', label: 'Gross profit percentage (e.g. 38.5)', answer: Math.round((gp / netSales) * 1000) / 10, tolerance: 0.11, isMoney: false },
    ],
  };
}

export const M6_LESSONS: Lesson[] = [cycleLesson, purchasesLesson, salesLesson, periodicLesson, workedLesson];

export const M6_EXERCISES: Exercise[] = [
  {
    id: 'm6.fob',
    moduleId: 'm6',
    stage: 'guided',
    title: 'FOB shipping point or destination?',
    summary: 'Who pays the freight, and who owns goods in transit.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      return { intro: [{ t: 'p', text: 'Answer for each situation.' }], spec: { kind: 'classify', categories: PARTIES, items: r.sample(FOB_POOL, 6) }, hints: ['FOB means “free on board”: the point named is where ownership, and the freight responsibility, passes to the buyer.'] };
    },
  },
  {
    id: 'm6.discounts',
    moduleId: 'm6',
    stage: 'guided',
    title: 'Credit terms and discounts',
    summary: 'Compute discounts and amounts paid.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const amount = r.money(500, 8000, 50);
      const returned = r.money(50, Math.floor(amount / 400), 10);
      const t = parseTerms(r.pick(['2/10, n/30', '1/10, n/30', '3/15, n/45']));
      const invDate = '2026-04-03';
      const early = `2026-04-${String(3 + t.discountDays).padStart(2, '0')}`;
      const late = `2026-04-${String(4 + t.discountDays).padStart(2, '0')}`;
      const disc = discountFor(amount - returned, invDate, early, t);
      return {
        intro: [{ t: 'p', text: `An invoice for ${$(amount)} dated April 3 has terms ${t.label}. Goods costing ${$(returned)} are returned on April 5.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'disc', label: `Discount if paid on ${early.slice(5).replace('-', '/')}`, answer: disc, mistakes: [{ value: discountFor(amount, invDate, early, t), message: 'Compute the discount after subtracting the return.' }] },
            { id: 'cash', label: 'Cash paid on that date', answer: amount - returned - disc },
            { id: 'late', label: `Cash paid on ${late.slice(5).replace('-', '/')} instead`, answer: amount - returned, mistakes: [{ value: amount - returned - disc, message: 'The discount period has ended by then.' }] },
          ],
        },
        hints: [`${t.label}: ${t.discountBp / 100}% off if paid within ${t.discountDays} days of the invoice date.`, 'The discount is computed on the amount still owed after returns.'],
      };
    },
  },
  {
    id: 'm6.perpetual',
    moduleId: 'm6',
    stage: 'guided',
    title: 'Journalize a perpetual merchandising cycle',
    summary: 'Purchase, return, payment with discount, sale, customer return, receipt.',
    version: 1,
    build(seed) {
      const c = cycle(rng(seed));
      return {
        intro: [{ t: 'p', text: `**${c.shop}** uses a perpetual inventory system and the merchandiser chart of accounts. Record each transaction.` }],
        spec: { kind: 'journal', chartTemplate: 'merchandiser', entries: perpetualTasks(c) },
        hints: ['Every sale in a perpetual system has a second part at cost: debit Cost of Goods Sold, credit Merchandise Inventory.', 'A purchase discount (perpetual) reduces Merchandise Inventory; a sales discount is a contra-revenue account.', 'Discounts are 2% of the balance after returns.'],
      };
    },
  },
  {
    id: 'm6.gross',
    moduleId: 'm6',
    stage: 'guided',
    title: 'Net sales, cost of goods sold and gross profit',
    summary: 'A periodic-system income statement, top section.',
    version: 1,
    build(seed) {
      const g = grossProfitQuestions(rng(seed));
      return {
        intro: [{ t: 'list', items: g.intro }],
        spec: { kind: 'numeric', questions: g.questions },
        hints: ['Net sales = sales − returns − discounts.', 'COGS = beginning inventory + purchases − purchase returns − purchase discounts + freight-in − ending inventory.', 'Gross profit % = gross profit ÷ net sales × 100.'],
      };
    },
  },
  {
    id: 'm6.case.periodic',
    moduleId: 'm6',
    stage: 'case',
    title: 'Case: the periodic system',
    summary: 'Journalize purchases, returns, payment and a sale under a periodic system.',
    version: 1,
    build(seed) {
      const c = cycle(rng(seed ^ 0x6a09e667));
      return { intro: [{ t: 'p', text: `${c.shop} uses a **periodic** inventory system.` }], spec: { kind: 'journal', chartTemplate: 'merchandiser', entries: periodicTasks(c) }, hints: [] };
    },
  },
  {
    id: 'm6.case.income',
    moduleId: 'm6',
    stage: 'case',
    title: 'Case: gross profit analysis',
    summary: 'New figures, no hints.',
    version: 1,
    build(seed) {
      const g = grossProfitQuestions(rng(seed ^ 0xbb67ae85));
      return { intro: [{ t: 'list', items: g.intro }], spec: { kind: 'numeric', questions: g.questions }, hints: [] };
    },
  },
];
