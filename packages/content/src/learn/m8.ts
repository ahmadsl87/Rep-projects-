/** Module 8: Inventories and cost of goods sold. Original text and examples. */
import { endingInventoryErrorEffects, formatMoney, inventoryTurnover, lowerOfCost, periodic, perpetual, type Movement } from '@ledgerlab/engine';
import type { ChoiceQuestion, ClassifyItem, KeyLine, NumericQuestion } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import type { Block, Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m);
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });

const SHOPS = ['Harbor Paddle Co.', 'Copperleaf Lamps', 'Brightwater Aquatics', 'Maple Row Furniture', 'Quarry Hill Tools', 'Saltmarsh Kites'];

// ── Lessons ────────────────────────────────────────────────────────

const flowLesson: Lesson = {
  id: 'm8.flow',
  moduleId: 'm8',
  kind: 'concept',
  title: 'Cost flow assumptions',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'When identical units are bought at different costs, the company must decide which costs go to **cost of goods sold** and which stay in **ending inventory**. The physical flow of goods does not have to match the cost flow the company chooses.' },
    { t: 'p', text: '**Cost of goods available for sale** = beginning inventory + purchases. Every method splits that same total between cost of goods sold and ending inventory.' },
    {
      t: 'table',
      head: ['Method', 'Cost of goods sold uses…', 'Ending inventory uses…'],
      rows: [
        ['Specific identification', 'The actual cost of each unit sold', 'The actual cost of the units kept'],
        ['FIFO (first-in, first-out)', 'The oldest costs', 'The most recent costs'],
        ['LIFO (last-in, first-out)', 'The most recent costs', 'The oldest costs'],
        ['Average cost', 'Cost available ÷ units available', 'The same average'],
      ],
    },
    { t: 'callout', tone: 'key', title: 'When prices are rising', text: 'FIFO gives the **lowest** cost of goods sold, so the highest gross profit and net income, and an ending inventory close to current cost. LIFO gives the **highest** cost of goods sold, so lower income and lower income taxes. Average cost falls in between.' },
    { t: 'p', text: 'LIFO is allowed under US GAAP but **not under IFRS**. In the United States, a company that uses LIFO for income taxes must also use it in its financial statements (the **LIFO conformity rule**). Whatever method is chosen, it must be applied **consistently** and disclosed.' },
  ],
};

const systemsLesson: Lesson = {
  id: 'm8.systems',
  moduleId: 'm8',
  kind: 'concept',
  title: 'The methods in perpetual and periodic systems',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'In a **periodic** system, cost is assigned once, at the end of the period, using all the purchases of the period. In a **perpetual** system, cost is assigned at the moment of each sale, using only the units on hand at that moment.' },
    { t: 'list', items: ['**FIFO** gives the same answer either way: the oldest units are always the oldest.', '**LIFO** can differ: a perpetual system can only use purchases made before the sale.', '**Average cost** differs: a perpetual system recalculates a **moving average** after each purchase.'] },
    { t: 'callout', tone: 'tip', text: 'In LedgerLab, the Inventory page of a perpetual company shows a side-by-side comparison of FIFO, LIFO and average cost for the company’s own purchases and sales, so you can see the effect on cost of goods sold and gross profit.' },
  ],
};

const lcnrvLesson: Lesson = {
  id: 'm8.lcnrv',
  moduleId: 'm8',
  kind: 'concept',
  title: 'Lower of cost and net realizable value',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'Inventory may not be reported above what the company expects to get for it. **Net realizable value (NRV)** = estimated selling price − costs to complete and sell. If NRV falls below cost, the inventory is **written down** to NRV and the loss is recognized now, usually in cost of goods sold.' },
    { t: 'entry', caption: 'Writing down inventory by $1,350', lines: [{ account: 'Cost of Goods Sold', debit: 1350 * K }, { account: 'Merchandise Inventory', credit: 1350 * K }] },
    { t: 'p', text: 'The test can be applied item by item (the most common approach), by category, or to the inventory as a whole. Item by item gives the largest write-down, because increases on one item cannot offset decreases on another.' },
    { t: 'callout', tone: 'warn', title: 'LIFO and the retail method', text: 'Companies using LIFO or the retail method apply **lower of cost or market** instead, where market is generally current replacement cost within a ceiling (NRV) and a floor (NRV less a normal profit margin). Under US GAAP a write-down is never reversed; IFRS allows a reversal up to the original cost.' },
    { t: 'p', text: '**Shrinkage** (theft, breakage, miscounts) is found by comparing the physical count with the perpetual records. The shortage is also recorded as a debit to Cost of Goods Sold and a credit to Merchandise Inventory.' },
  ],
};

const errorsLesson: Lesson = {
  id: 'm8.errors',
  moduleId: 'm8',
  kind: 'concept',
  title: 'Inventory errors and inventory turnover',
  minutes: 11,
  blocks: [
    { t: 'p', text: 'Cost of goods sold = beginning inventory + purchases − ending inventory. An error in **ending** inventory therefore moves cost of goods sold in the opposite direction, and net income in the same direction.' },
    {
      t: 'table',
      head: ['Ending inventory overstated by $5,000', 'This year', 'Next year'],
      rows: [
        ['Inventory (ending / beginning)', 'Overstated $5,000', 'Beginning overstated $5,000'],
        ['Cost of goods sold', 'Understated $5,000', 'Overstated $5,000'],
        ['Net income', 'Overstated $5,000', 'Understated $5,000'],
        ['Retained earnings at year end', 'Overstated $5,000', 'Correct'],
      ],
    },
    { t: 'callout', tone: 'key', title: 'The error counterbalances', text: 'Over the two years combined, net income is correct and retained earnings is right again at the end of the second year, but both years’ income statements are wrong, and so is the first year’s balance sheet. (Ignoring income taxes.)' },
    { t: 'h', text: 'How quickly inventory sells' },
    { t: 'p', text: '**Inventory turnover** = cost of goods sold ÷ average inventory, where average inventory = (beginning + ending) ÷ 2. **Days in inventory** = 365 ÷ turnover. A higher turnover means goods sell faster, but compare only with the same company over time or with similar companies.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm8.worked',
  moduleId: 'm8',
  kind: 'worked_example',
  title: 'Worked example: three methods, one set of purchases',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Harbor Paddle Co. sells one model of kayak paddle and uses a **periodic** system. A count on December 31 finds **70 paddles** on hand.' },
    { t: 'table', head: ['', 'Units', 'Unit cost', 'Total'], numeric: [1, 2, 3], rows: [['Beginning inventory', '40', '$20', '$800'], ['March purchase', '60', '$22', '$1,320'], ['August purchase', '50', '$25', '$1,250'], ['**Available for sale**', '**150**', '', '**$3,370**']] },
    {
      t: 'steps',
      steps: [
        { title: 'FIFO', body: [{ t: 'p', text: 'Ending inventory is the **latest** 70 units: 50 × $25 + 20 × $22 = **$1,690**. Cost of goods sold = $3,370 − $1,690 = **$1,680**.' }] },
        { title: 'LIFO', body: [{ t: 'p', text: 'Ending inventory is the **oldest** 70 units: 40 × $20 + 30 × $22 = **$1,460**. Cost of goods sold = $3,370 − $1,460 = **$1,910**.' }] },
        { title: 'Average cost', body: [{ t: 'p', text: 'Average = $3,370 ÷ 150 = $22.4667 per unit. Ending inventory = 70 × $22.4667 = **$1,572.67**. Cost of goods sold = **$1,797.33**.' }] },
        { title: 'Compare', body: [{ t: 'p', text: 'Prices rose during the year, so FIFO shows the lowest cost of goods sold ($1,680) and LIFO the highest ($1,910). If sales were $5,000, gross profit would be $3,320 under FIFO and $3,090 under LIFO: a $230 difference from the method alone.' }] },
      ],
    },
  ],
};

// ── Generators ─────────────────────────────────────────────────────

function purchasesData(r: Rng) {
  const base = r.int(10, 40);
  const rising = r.next() < 0.75;
  const step = () => (rising ? 1 : -1) * r.int(1, 4);
  const u0 = base;
  const u1 = u0 + step();
  const u2 = u1 + step();
  const u3 = u2 + step();
  const lots = [
    { label: 'Beginning inventory', qty: r.int(2, 8) * 10, unit: u0 },
    { label: 'February purchase', qty: r.int(3, 9) * 10, unit: u1 },
    { label: 'June purchase', qty: r.int(3, 9) * 10, unit: u2 },
    { label: 'October purchase', qty: r.int(2, 6) * 10, unit: u3 },
  ];
  const available = lots.reduce((s, l) => s + l.qty, 0);
  const endingUnits = r.int(Math.ceil(available * 0.15), Math.floor(available * 0.45));
  const input = {
    beginning: [{ qty: lots[0]!.qty, cost: lots[0]!.qty * lots[0]!.unit * K }],
    purchases: lots.slice(1).map((l) => ({ qty: l.qty, cost: l.qty * l.unit * K })),
    endingUnits,
  };
  return { lots, endingUnits, rising, shop: r.pick(SHOPS), fifo: periodic('fifo', input), lifo: periodic('lifo', input), avg: periodic('wavg', input) };
}

const lotsTable = (lots: { label: string; qty: number; unit: number }[]): Block => ({ t: 'table', head: ['', 'Units', 'Unit cost'], numeric: [1, 2], rows: lots.map((l) => [l.label, String(l.qty), $(l.unit * K)]) });

function perpetualData(r: Rng) {
  const u0 = r.int(8, 30);
  const u1 = u0 + r.int(1, 4);
  const u2 = u1 + r.int(1, 4);
  const b = r.int(2, 5) * 10;
  const p1 = r.int(3, 6) * 10;
  const s1 = r.int(Math.ceil((b + p1) * 0.4), Math.floor((b + p1) * 0.8));
  const p2 = r.int(2, 5) * 10;
  const s2 = r.int(Math.ceil((b + p1 - s1 + p2) * 0.3), Math.floor((b + p1 - s1 + p2) * 0.7));
  const moves: Movement[] = [
    { id: 'beg', kind: 'in', qty: b, cost: b * u0 * K },
    { id: 'p1', kind: 'in', qty: p1, cost: p1 * u1 * K },
    { id: 's1', kind: 'out', qty: s1 },
    { id: 'p2', kind: 'in', qty: p2, cost: p2 * u2 * K },
    { id: 's2', kind: 'out', qty: s2 },
  ];
  const cogs = (m: 'fifo' | 'lifo' | 'wavg') => {
    const res = perpetual(m, moves);
    return { cogs: (res.issued.get('s1') ?? 0) + (res.issued.get('s2') ?? 0), ending: res.onHand.cost };
  };
  const text = [
    `Jan 1: beginning inventory ${b} units at ${$(u0 * K)}.`,
    `Mar 4: purchased ${p1} units at ${$(u1 * K)}.`,
    `May 19: sold ${s1} units.`,
    `Aug 2: purchased ${p2} units at ${$(u2 * K)}.`,
    `Nov 11: sold ${s2} units.`,
  ];
  const periodicLifo = periodic('lifo', { beginning: [{ qty: b, cost: b * u0 * K }], purchases: [{ qty: p1, cost: p1 * u1 * K }, { qty: p2, cost: p2 * u2 * K }], endingUnits: b + p1 + p2 - s1 - s2 });
  return { text, fifo: cogs('fifo'), lifo: cogs('lifo'), avg: cogs('wavg'), periodicLifoCogs: periodicLifo.cogs, shop: r.pick(SHOPS) };
}

function lcnrvData(r: Rng) {
  const names = r.sample(['Desk lamps', 'Floor lamps', 'Lamp shades', 'Pendant lights', 'Bulb packs', 'Wall sconces'], 3);
  const items = names.map((name, i) => {
    const qty = r.int(2, 12) * 10;
    const unit = r.int(15, 90);
    // Make at least one item fall below cost, and at least one stay above.
    const below = i === 0 ? true : i === 1 ? false : r.next() < 0.5;
    const nrvUnit = below ? unit - r.int(1, Math.max(1, Math.floor(unit / 4))) : unit + r.int(1, 20);
    const cost = qty * unit * K;
    const nrv = qty * nrvUnit * K;
    return { name, qty, unit, nrvUnit, cost, nrv, ...lowerOfCost(cost, nrv) };
  });
  const total = items.reduce((s, i) => ({ cost: s.cost + i.cost, nrv: s.nrv + i.nrv, value: s.value + i.value, writeDown: s.writeDown + i.writeDown }), { cost: 0, nrv: 0, value: 0, writeDown: 0 });
  return { items: r.shuffle(items), total, shop: r.pick(SHOPS) };
}

const EFFECTS = [
  { id: 'overstated', label: 'Overstated' },
  { id: 'understated', label: 'Understated' },
  { id: 'no effect', label: 'No effect' },
];

function errorItems(r: Rng): { direction: 'overstated' | 'understated'; amount: number; items: ClassifyItem[] } {
  const direction = r.pick(['overstated', 'understated'] as const);
  const amount = r.money(1000, 12000, 100);
  const e = endingInventoryErrorEffects(direction);
  const why = (what: string, eff: string) => `${what} is ${eff}.`;
  const items: ClassifyItem[] = [
    { id: 'y1cogs', text: 'Year 1 cost of goods sold', correct: e.thisYear.cogs, explain: 'Ending inventory is subtracted in computing cost of goods sold, so it moves the opposite way.' },
    { id: 'y1ni', text: 'Year 1 net income', correct: e.thisYear.netIncome, explain: 'Net income moves opposite to cost of goods sold.' },
    { id: 'y1assets', text: 'Total assets at the end of year 1', correct: e.thisYear.endingInventory, explain: why('Inventory on the balance sheet', direction) },
    { id: 'y1re', text: 'Retained earnings at the end of year 1', correct: e.thisYear.retainedEarnings, explain: 'Year 1 net income flows into retained earnings.' },
    { id: 'y2cogs', text: 'Year 2 cost of goods sold', correct: e.nextYear.cogs, explain: 'Year 1 ending inventory is year 2 beginning inventory, which is added in computing cost of goods sold.' },
    { id: 'y2ni', text: 'Year 2 net income', correct: e.nextYear.netIncome, explain: 'The error reverses in year 2.' },
    { id: 'y2re', text: 'Retained earnings at the end of year 2', correct: e.nextYear.retainedEarnings, explain: 'The two years’ errors offset, so retained earnings is correct again.' },
  ];
  return { direction, amount, items: r.shuffle(items) };
}

const methodQuestions: ChoiceQuestion[] = [
  { id: 'q1', prompt: 'Prices have risen all year. Which method reports the highest net income?', choices: [{ id: 'fifo', text: 'FIFO' }, { id: 'lifo', text: 'LIFO' }, { id: 'avg', text: 'Average cost' }], correct: 'fifo', explain: 'FIFO charges the oldest, cheapest costs to cost of goods sold.' },
  { id: 'q2', prompt: 'Prices have risen all year. Which method results in the lowest income taxes?', choices: [{ id: 'fifo', text: 'FIFO' }, { id: 'lifo', text: 'LIFO' }, { id: 'avg', text: 'Average cost' }], correct: 'lifo', explain: 'LIFO charges the newest, highest costs to cost of goods sold, so taxable income is lower.' },
  { id: 'q3', prompt: 'Which method reports ending inventory closest to current replacement cost when prices change?', choices: [{ id: 'fifo', text: 'FIFO' }, { id: 'lifo', text: 'LIFO' }, { id: 'avg', text: 'Average cost' }], correct: 'fifo', explain: 'FIFO leaves the most recent costs in ending inventory.' },
  { id: 'q4', prompt: 'A company reports under IFRS. Which method may it NOT use?', choices: [{ id: 'fifo', text: 'FIFO' }, { id: 'lifo', text: 'LIFO' }, { id: 'avg', text: 'Weighted average' }, { id: 'spec', text: 'Specific identification' }], correct: 'lifo', explain: 'IFRS prohibits LIFO.' },
  { id: 'q5', prompt: 'A US company uses LIFO on its tax return. What does the LIFO conformity rule require?', choices: [{ id: 'fs', text: 'It must also use LIFO in its financial statements' }, { id: 'fifo', text: 'It must report FIFO figures in its financial statements' }, { id: 'none', text: 'Nothing: tax and book methods are independent' }], correct: 'fs', explain: 'Using LIFO for taxes requires using it for financial reporting too.' },
  { id: 'q6', prompt: 'Which method gives the same cost of goods sold in a perpetual and a periodic system?', choices: [{ id: 'fifo', text: 'FIFO' }, { id: 'lifo', text: 'LIFO' }, { id: 'avg', text: 'Average cost' }], correct: 'fifo', explain: 'Under FIFO the oldest units are the oldest, whenever cost is assigned.' },
  { id: 'q7', prompt: 'Inventory with a cost of $8,000 has a net realizable value of $7,400. Under US GAAP, how is it reported?', choices: [{ id: 'nrv', text: 'At $7,400, with a $600 loss recognized now' }, { id: 'cost', text: 'At $8,000 until it is sold' }, { id: 'note', text: 'At $8,000, with the decline disclosed in a note' }], correct: 'nrv', explain: 'Inventory is written down to NRV when NRV is below cost.' },
];

// ── Exercises ──────────────────────────────────────────────────────

export const M8_LESSONS: Lesson[] = [flowLesson, systemsLesson, lcnrvLesson, errorsLesson, workedLesson];

export const M8_EXERCISES: Exercise[] = [
  {
    id: 'm8.periodic-methods',
    moduleId: 'm8',
    stage: 'guided',
    title: 'FIFO, LIFO and average cost (periodic)',
    summary: 'Split goods available between ending inventory and cost of goods sold.',
    version: 1,
    build(seed) {
      const d = purchasesData(rng(seed));
      const avgMistake = d.lots.reduce((s, l) => s + l.unit, 0) / d.lots.length;
      return {
        intro: [{ t: 'p', text: `${d.shop} uses a periodic system. A count at year end finds **${d.endingUnits} units** on hand.` }, lotsTable(d.lots), { t: 'p', text: 'Average cost: round the total, not the unit cost (answers within $1 are accepted).' }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'avail', label: 'Cost of goods available for sale', answer: d.fifo.costAvailable },
            { id: 'fifoEnd', label: 'FIFO ending inventory', answer: d.fifo.ending, mistakes: [{ value: d.lifo.ending, message: 'That uses the oldest costs (LIFO). FIFO keeps the most recent costs in ending inventory.' }] },
            { id: 'fifoCogs', label: 'FIFO cost of goods sold', answer: d.fifo.cogs },
            { id: 'lifoEnd', label: 'LIFO ending inventory', answer: d.lifo.ending, mistakes: [{ value: d.fifo.ending, message: 'That uses the most recent costs (FIFO). LIFO keeps the oldest costs in ending inventory.' }] },
            { id: 'lifoCogs', label: 'LIFO cost of goods sold', answer: d.lifo.cogs },
            { id: 'avgEnd', label: 'Average-cost ending inventory', answer: d.avg.ending, tolerance: 100, mistakes: [{ value: Math.round(avgMistake * d.endingUnits * K), message: 'Weight the average by units: divide total cost available by total units available, not the four unit costs by four.' }] },
          ],
        },
        hints: ['Cost available = the sum of units × unit cost for every row.', 'FIFO: ending inventory comes from the latest purchases, working backwards.', 'LIFO: ending inventory comes from beginning inventory, working forwards.', 'Cost of goods sold = cost available − ending inventory.'],
      };
    },
  },
  {
    id: 'm8.perpetual-methods',
    moduleId: 'm8',
    stage: 'guided',
    title: 'Perpetual FIFO, LIFO and moving average',
    summary: 'Assign cost at the moment of each sale.',
    version: 1,
    build(seed) {
      const d = perpetualData(rng(seed));
      return {
        intro: [{ t: 'p', text: `${d.shop} uses a **perpetual** system. Its records for one product:` }, { t: 'list', items: d.text }, { t: 'p', text: 'Moving average: answers within $1 are accepted.' }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'fifo', label: 'Cost of goods sold, perpetual FIFO', answer: d.fifo.cogs },
            { id: 'lifo', label: 'Cost of goods sold, perpetual LIFO', answer: d.lifo.cogs, mistakes: d.periodicLifoCogs !== d.lifo.cogs ? [{ value: d.periodicLifoCogs, message: 'That is periodic LIFO. In a perpetual system the May sale can only use units bought before May.' }] : [] },
            { id: 'avg', label: 'Cost of goods sold, moving average', answer: d.avg.cogs, tolerance: 100 },
            { id: 'avgEnd', label: 'Ending inventory, moving average', answer: d.avg.ending, tolerance: 100 },
          ],
        },
        hints: ['Work through the dates in order and keep a running list of the units on hand and their costs.', 'LIFO: each sale takes the most recent units on hand at that date.', 'Moving average: recompute the average after each purchase; a sale does not change it.'],
      };
    },
  },
  {
    id: 'm8.lcnrv-calc',
    moduleId: 'm8',
    stage: 'guided',
    title: 'Lower of cost and net realizable value',
    summary: 'Item-by-item write-down.',
    version: 1,
    build(seed) {
      const d = lcnrvData(rng(seed));
      const totalWay = lowerOfCost(d.total.cost, d.total.nrv);
      return {
        intro: [
          { t: 'p', text: `${d.shop} uses FIFO. At year end:` },
          { t: 'table', head: ['Item', 'Units', 'Unit cost', 'Unit NRV'], numeric: [1, 2, 3], rows: d.items.map((i) => [i.name, String(i.qty), $(i.unit * K), $(i.nrvUnit * K)]) },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'cost', label: 'Total cost', answer: d.total.cost },
            { id: 'value', label: 'Inventory reported on the balance sheet (item by item)', answer: d.total.value, mistakes: totalWay.writeDown !== d.total.writeDown ? [{ value: totalWay.value, message: 'That applies the test to the total. Apply it item by item: an increase on one item does not offset a loss on another.' }] : [] },
            { id: 'wd', label: 'Write-down recognized', answer: d.total.writeDown },
          ],
        },
        hints: ['For each item, compare total cost with total NRV and keep the lower.', 'Write-down = total cost − total of the lower amounts.'],
      };
    },
  },
  {
    id: 'm8.error-effects',
    moduleId: 'm8',
    stage: 'guided',
    title: 'Effects of an inventory error',
    summary: 'Trace an ending-inventory error through two years.',
    version: 1,
    build(seed) {
      const d = errorItems(rng(seed));
      return {
        intro: [{ t: 'p', text: `At the end of year 1, a company’s physical count was wrong: ending inventory was **${d.direction}** by ${$(d.amount)}. The error was never found. Ignoring income taxes, what is the effect on each item?` }],
        spec: { kind: 'classify', categories: EFFECTS, items: d.items },
        hints: ['Cost of goods sold = beginning inventory + purchases − ending inventory.', 'Year 1 ending inventory becomes year 2 beginning inventory.', 'Add the two years’ effects on net income to find the effect on retained earnings at the end of year 2.'],
      };
    },
  },
  {
    id: 'm8.turnover',
    moduleId: 'm8',
    stage: 'guided',
    title: 'Inventory turnover and days in inventory',
    summary: 'How fast does inventory sell?',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const beg = r.money(20000, 90000, 500);
      const end = r.money(20000, 90000, 500);
      const turnover = r.int(30, 120) / 10;
      const cogs = Math.round(((beg + end) / 2) * turnover / 10000) * 10000;
      const t = inventoryTurnover(cogs, beg, end);
      return {
        intro: [{ t: 'p', text: `${r.pick(SHOPS)}: cost of goods sold ${$(cogs)}; inventory ${$(beg)} at the start of the year and ${$(end)} at the end.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'avg', label: 'Average inventory', answer: Math.round((beg + end) / 2) },
            { id: 'turn', label: 'Inventory turnover (times, to 2 decimals)', answer: t.turnover, tolerance: 0.011, isMoney: false, mistakes: [{ value: Math.round((cogs / end) * 100) / 100, message: 'Divide by average inventory, not ending inventory.' }] },
            { id: 'days', label: 'Days in inventory (to 1 decimal)', answer: t.days, tolerance: 0.25, isMoney: false },
          ],
        },
        hints: ['Average inventory = (beginning + ending) ÷ 2.', 'Turnover = cost of goods sold ÷ average inventory.', 'Days in inventory = 365 ÷ turnover.'],
      };
    },
  },
  {
    id: 'm8.concepts',
    moduleId: 'm8',
    stage: 'guided',
    title: 'Choosing a method',
    summary: 'Income, taxes, IFRS and LIFO conformity.',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Choose the best answer.' }], spec: { kind: 'choice', questions: rng(seed).sample(methodQuestions, 5) }, hints: ['Think about which costs go to cost of goods sold when prices are rising.'] };
    },
  },
  {
    id: 'm8.case.compare',
    moduleId: 'm8',
    stage: 'case',
    title: 'Case: the method decision',
    summary: 'Gross profit and taxes under FIFO and LIFO.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x2545f491);
      const d = purchasesData(r);
      const unitsSold = d.fifo.unitsAvailable - d.endingUnits;
      const price = (Math.max(...d.lots.map((l) => l.unit)) + r.int(8, 25)) * K;
      const sales = unitsSold * price;
      const taxBp = r.pick([2100, 2500, 3000]);
      const gpF = sales - d.fifo.cogs;
      const gpL = sales - d.lifo.cogs;
      const diff = gpF - gpL;
      const tax = Math.round((diff * taxBp) / 10000);
      return {
        intro: [{ t: 'p', text: `${d.shop} (periodic) sold ${unitsSold} units at ${$(price)} each and has ${d.endingUnits} units on hand. Its income tax rate is ${taxBp / 100}%.` }, lotsTable(d.lots)],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'gpf', label: 'Gross profit under FIFO', answer: gpF },
            { id: 'gpl', label: 'Gross profit under LIFO', answer: gpL },
            { id: 'tax', label: 'Income taxes saved (+) or added (−) by choosing LIFO instead of FIFO', answer: tax, mistakes: [{ value: diff, message: 'Multiply the difference in gross profit by the tax rate.' }, { value: -tax, message: 'Check the sign: lower income under LIFO means less tax.' }] },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm8.case.yearend',
    moduleId: 'm8',
    stage: 'case',
    title: 'Case: year-end inventory adjustments',
    summary: 'Shrinkage and an LCNRV write-down in the journal.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x7f4a7c15);
      const d = lcnrvData(r);
      const unit = r.int(12, 60);
      const missing = r.int(2, 9);
      const shrink = unit * missing * K;
      const tasks: JournalTask[] = [
        { id: 'y1', date: '2026-12-31', prompt: `The perpetual records show ${missing} more units of a ${$(unit * K)} item than the physical count. Record the shrinkage.`, key: { lines: [dr('cogs', shrink, 'Shrinkage is a cost of the goods: debit Cost of Goods Sold.'), cr('merchandise_inventory', shrink, 'The goods are gone: reduce inventory to the count.')] } },
        { id: 'y2', date: '2026-12-31', prompt: `After the count, inventory costing ${$(d.total.cost)} has a net realizable value of ${$(d.total.value)} on an item-by-item basis. Record the write-down.`, key: { lines: [dr('cogs', d.total.writeDown, 'The loss in value is recognized now, in cost of goods sold.'), cr('merchandise_inventory', d.total.writeDown, 'Inventory may not be reported above NRV.')] } },
      ];
      return { intro: [{ t: 'p', text: `${d.shop} uses a perpetual system. Record the year-end adjustments.` }], spec: { kind: 'journal', chartTemplate: 'merchandiser', entries: tasks }, hints: [] };
    },
  },
  {
    id: 'm8.case.errors',
    moduleId: 'm8',
    stage: 'case',
    title: 'Case: correcting income for an inventory error',
    summary: 'Restate two years of net income.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x1b873593);
      const direction = r.pick(['overstated', 'understated'] as const);
      const err = r.money(1500, 9000, 100);
      const ni1 = r.money(30000, 90000, 100);
      const ni2 = r.money(30000, 90000, 100);
      const s = direction === 'overstated' ? 1 : -1;
      const questions: NumericQuestion[] = [
        { id: 'c1', label: 'Corrected net income, year 1', answer: ni1 - s * err, mistakes: [{ value: ni1 + s * err, message: `An ${direction} ending inventory ${direction === 'overstated' ? 'understates' : 'overstates'} cost of goods sold, so reported income is too ${direction === 'overstated' ? 'high' : 'low'}.` }] },
        { id: 'c2', label: 'Corrected net income, year 2', answer: ni2 + s * err, mistakes: [{ value: ni2 - s * err, message: 'In year 2 the error reverses through beginning inventory.' }] },
        { id: 're', label: 'Error in retained earnings at the end of year 2 (0 if none)', answer: 0, mistakes: [{ value: err, message: 'The two years’ errors offset.' }, { value: -err, message: 'The two years’ errors offset.' }] },
      ];
      return {
        intro: [{ t: 'p', text: `Reported net income was ${$(ni1)} in year 1 and ${$(ni2)} in year 2. An auditor finds that year 1 ending inventory was **${direction}** by ${$(err)}. Ignore income taxes.` }],
        spec: { kind: 'numeric', questions },
        hints: [],
      };
    },
  },
];
