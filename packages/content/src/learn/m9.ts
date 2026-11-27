/** Module 9: Plant and intangible assets. Original text and examples. */
import { accumulatedThrough, allocate, depreciationSchedule, disposal, formatMoney, impairment, revisedDepreciation, type AssetSpec } from '@ledgerlab/engine';
import type { ChoiceQuestion, ClassifyItem, KeyLine } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m);
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });
const FIRMS = ['Ridgecrest Printing', 'Tidewater Bakery', 'Northgate Labs', 'Pinehurst Dental', 'Silver Creek Brewing', 'Orchard Lane Logistics'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// ── Lessons ────────────────────────────────────────────────────────

const costLesson: Lesson = {
  id: 'm9.cost',
  moduleId: 'm9',
  kind: 'concept',
  title: 'What goes into the cost of a plant asset',
  minutes: 10,
  blocks: [
    { t: 'p', text: '**Plant assets** (property, plant and equipment) are long-lived tangible assets used in operations. Their cost includes every reasonable and necessary expenditure to acquire the asset and get it **ready for use**: purchase price, sales taxes, freight, installation, testing.' },
    {
      t: 'table',
      head: ['Asset', 'Include in cost', 'Expense instead'],
      rows: [
        ['Land', 'Price, commissions, title fees, clearing and grading, removing an old building (less salvage)', 'Annual property taxes after purchase'],
        ['Land improvements', 'Driveways, parking lots, fences, lighting (depreciated: they wear out)', ''],
        ['Building', 'Price or construction cost, architect fees, permits', 'Repairs after the building is in use'],
        ['Equipment', 'Price, taxes, freight, installation, testing', 'Insurance and repairs after it is in use, damage in transit caused by carelessness'],
      ],
    },
    { t: 'p', text: '**Capital expenditures** that extend an asset’s life or improve it are added to the asset. **Revenue expenditures** (ordinary repairs and maintenance) are expensed as incurred.' },
    { t: 'callout', tone: 'key', title: 'Lump-sum purchases', text: 'When land and a building are bought together for one price, allocate the price by **relative fair value**: each asset’s share = its fair value ÷ total fair value × price. Land is never depreciated, so the split matters.' },
  ],
};

const methodsLesson: Lesson = {
  id: 'm9.methods',
  moduleId: 'm9',
  kind: 'concept',
  title: 'Depreciation methods',
  minutes: 14,
  blocks: [
    { t: 'p', text: '**Depreciation** allocates the cost of a plant asset, less its estimated **salvage (residual) value**, to the periods that benefit from it. It is an allocation of cost, not a measure of the asset’s market value. **Book value** = cost − accumulated depreciation.' },
    {
      t: 'table',
      head: ['Method', 'Each year’s depreciation', 'Pattern'],
      rows: [
        ['Straight-line', '(Cost − salvage) ÷ useful life', 'Same every year'],
        ['Units of output', '(Cost − salvage) ÷ total units × units this year', 'Follows use'],
        ['Double-declining balance', 'Book value at the start of the year × (2 ÷ life)', 'Highest in year 1 (accelerated)'],
      ],
    },
    { t: 'callout', tone: 'warn', title: 'Declining balance ignores salvage, until the end', text: 'The rate is applied to the full book value, not cost − salvage. But depreciation stops when book value reaches salvage value: the last year takes only what is left down to salvage.' },
    { t: 'p', text: 'All three methods depreciate the same total over the life. They differ only in timing. Companies often use an accelerated method (MACRS) for income taxes and straight-line in their financial statements, which is allowed.' },
  ],
};

const partialLesson: Lesson = {
  id: 'm9.partial',
  moduleId: 'm9',
  kind: 'concept',
  title: 'Partial years and changes in estimates',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'Assets are bought and sold during the year. Depreciation is then computed for the months the asset was in use. LedgerLab uses whole months: an asset placed in service by the 15th counts from that month, otherwise from the next month. (Your instructor may use another convention, such as a half-year.)' },
    { t: 'p', text: 'Straight-line: annual amount × months ÷ 12. Double-declining: book value × rate × months ÷ 12 in the first year, then a full year on the declining book value.' },
    { t: 'callout', tone: 'key', title: 'Revising estimates is prospective', text: 'If the useful life or salvage value changes, do not correct past years. Spread the **remaining** depreciable amount (book value − new salvage) over the **remaining** life.' },
  ],
};

const disposalLesson: Lesson = {
  id: 'm9.disposal',
  moduleId: 'm9',
  kind: 'concept',
  title: 'Disposals, impairment and intangible assets',
  minutes: 13,
  blocks: [
    { t: 'p', text: 'To dispose of a plant asset: (1) record depreciation up to the disposal date; (2) remove the asset’s cost and its accumulated depreciation; (3) record any cash received; (4) the difference between cash and book value is a **gain** or **loss**.' },
    { t: 'entry', caption: 'Selling equipment (cost $40,000, accumulated $31,000) for $7,500', lines: [{ account: 'Cash', debit: 7500 * K }, { account: 'Accumulated Depreciation, Equipment', debit: 31000 * K }, { account: 'Loss on Disposal of Assets', debit: 1500 * K }, { account: 'Equipment', credit: 40000 * K }], memo: 'Book value $9,000; cash $7,500; loss $1,500.' },
    { t: 'h', text: 'Impairment' },
    { t: 'p', text: 'Under US GAAP, an asset held for use is **impaired** when its carrying amount is more than the undiscounted future cash flows it is expected to produce. The impairment loss writes it down to **fair value**. Later recoveries are not recognized.' },
    { t: 'h', text: 'Intangible assets' },
    {
      t: 'list',
      items: [
        '**Patents, copyrights, franchises**: recorded at cost and amortized (usually straight-line, no salvage) over the shorter of legal life and useful life.',
        '**Goodwill**: recorded only when a business is purchased, as the price paid above the fair value of its identifiable net assets. It is not amortized but tested for impairment.',
        '**Research and development** costs are expensed as incurred, even if they lead to a valuable patent.',
        '**Trademarks** with an indefinite life are not amortized.',
      ],
    },
    { t: 'callout', tone: 'tip', text: 'In LedgerLab, **Fixed Assets** keeps a register of plant and intangible assets, shows each schedule, posts depreciation through any date and handles disposals.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm9.worked',
  moduleId: 'm9',
  kind: 'worked_example',
  title: 'Worked example: one delivery van, three methods',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'Orchard Lane Logistics buys a van on **January 1** for $50,000. Estimated salvage $5,000, life 5 years or 100,000 miles. It is driven 18,000 miles in year 1 and 30,000 in year 2.' },
    {
      t: 'steps',
      steps: [
        { title: 'Straight-line', body: [{ t: 'p', text: '($50,000 − $5,000) ÷ 5 = **$9,000** a year.' }] },
        { title: 'Units of output', body: [{ t: 'p', text: '$45,000 ÷ 100,000 miles = $0.45 a mile. Year 1: 18,000 × $0.45 = **$8,100**. Year 2: 30,000 × $0.45 = **$13,500**.' }] },
        { title: 'Double-declining balance', body: [{ t: 'p', text: 'Rate = 2 ÷ 5 = 40%. Year 1: $50,000 × 40% = **$20,000**. Year 2: ($50,000 − $20,000) × 40% = **$12,000**. Book value after 2 years: $18,000.' }] },
        {
          title: 'Sell it at the start of year 3 for $20,000 (straight-line records)',
          body: [
            { t: 'p', text: 'Accumulated depreciation $18,000; book value $32,000; cash $20,000: a **loss of $12,000**.' },
            { t: 'entry', lines: [{ account: 'Cash', debit: 20000 * K }, { account: 'Accumulated Depreciation, Vehicles', debit: 18000 * K }, { account: 'Loss on Disposal of Assets', debit: 12000 * K }, { account: 'Vehicles', credit: 50000 * K }] },
          ],
        },
      ],
    },
  ],
};

// ── Generators ─────────────────────────────────────────────────────

function asset(r: Rng): AssetSpec & { firm: string } {
  const lifeYears = r.pick([4, 5, 8, 10]);
  const cost = r.money(20000, 120000, 1000);
  const salvage = r.money(1000, Math.max(1000, Math.floor(cost / 100 / 8)), 500);
  return { cost, salvage, lifeYears, method: 'straight_line', inService: '2026-01-01', firm: r.pick(FIRMS) };
}

const COST_PLACES = [
  { id: 'land', label: 'Land' },
  { id: 'building', label: 'Building' },
  { id: 'equipment', label: 'Equipment' },
  { id: 'expense', label: 'Expense' },
];

const COST_ITEMS: ClassifyItem[] = [
  { id: 'c1', text: 'Title search and legal fees to buy a lot', correct: 'land', explain: 'Costs to acquire land are part of its cost.' },
  { id: 'c2', text: 'Cost of demolishing an old shed on land just bought', correct: 'land', explain: 'Getting the land ready for its intended use.' },
  { id: 'c3', text: 'Architect’s fees for a new office building', correct: 'building', explain: 'Necessary to construct the building.' },
  { id: 'c4', text: 'Building permit', correct: 'building' },
  { id: 'c5', text: 'Freight to deliver a new packaging machine', correct: 'equipment', explain: 'Getting the asset to where it will be used.' },
  { id: 'c6', text: 'Installation and test runs of a new machine', correct: 'equipment', explain: 'Getting the asset ready for use.' },
  { id: 'c7', text: 'Sales tax on a new delivery truck', correct: 'equipment', explain: 'Part of the purchase price.' },
  { id: 'c8', text: 'Insurance on a truck for its first year of use', correct: 'expense', explain: 'A cost of using the asset, not acquiring it (prepaid, then expensed).' },
  { id: 'c9', text: 'Routine oil change and tune-up of a delivery truck', correct: 'expense', explain: 'An ordinary repair: a revenue expenditure.' },
  { id: 'c10', text: 'Property taxes on land for the year after purchase', correct: 'expense', explain: 'A cost of holding the land, recognized each year.' },
  { id: 'c11', text: 'Repairing a machine dropped by the company’s own workers while installing it', correct: 'expense', explain: 'Not a necessary cost: carelessness is a loss, not part of the asset.' },
];

const INTANGIBLE_QUESTIONS: ChoiceQuestion[] = [
  { id: 'i1', prompt: 'A company spends $400,000 on research that leads to a patent, and $25,000 in legal fees to register it. What is the patent’s cost?', choices: [{ id: 'a', text: '$25,000' }, { id: 'b', text: '$425,000' }, { id: 'c', text: '$400,000' }], correct: 'a', explain: 'Research and development is expensed; the legal costs of obtaining the patent are capitalized.' },
  { id: 'i2', prompt: 'When is goodwill recorded?', choices: [{ id: 'a', text: 'Only when another business is purchased' }, { id: 'b', text: 'Whenever a company has a strong reputation' }, { id: 'c', text: 'When management estimates its value each year' }], correct: 'a', explain: 'Internally generated goodwill is never recorded.' },
  { id: 'i3', prompt: 'How is goodwill accounted for after it is recorded?', choices: [{ id: 'a', text: 'Not amortized; tested for impairment' }, { id: 'b', text: 'Amortized over 40 years' }, { id: 'c', text: 'Written off immediately' }], correct: 'a' },
  { id: 'i4', prompt: 'A patent with 15 years of legal life left is expected to be useful for 6 years. Over how many years is it amortized?', choices: [{ id: 'a', text: '6' }, { id: 'b', text: '15' }, { id: 'c', text: '20' }], correct: 'a', explain: 'The shorter of legal life and useful life.' },
  { id: 'i5', prompt: 'A plant asset’s carrying amount is $90,000; undiscounted future cash flows are $95,000; fair value is $70,000. What impairment loss is recorded under US GAAP?', choices: [{ id: 'a', text: 'None' }, { id: 'b', text: '$20,000' }, { id: 'c', text: '$25,000' }], correct: 'a', explain: 'The asset passes the recoverability test: cash flows exceed its carrying amount.' },
  { id: 'i6', prompt: 'Which of these is depreciated?', choices: [{ id: 'a', text: 'A parking lot' }, { id: 'b', text: 'Land under a factory' }, { id: 'c', text: 'Goodwill' }], correct: 'a', explain: 'Land improvements wear out; land and goodwill are not depreciated.' },
];

// ── Exercises ──────────────────────────────────────────────────────

export const M9_LESSONS: Lesson[] = [costLesson, methodsLesson, partialLesson, disposalLesson, workedLesson];

export const M9_EXERCISES: Exercise[] = [
  {
    id: 'm9.capitalize',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Capitalize or expense?',
    summary: 'Which asset (if any) does each cost belong to?',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Classify each expenditure.' }], spec: { kind: 'classify', categories: COST_PLACES, items: rng(seed).sample(COST_ITEMS, 7) }, hints: ['Costs to acquire an asset and get it ready for use are capitalized.', 'Costs of using or maintaining it afterwards are expensed.'] };
    },
  },
  {
    id: 'm9.lumpsum',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Lump-sum purchase',
    summary: 'Allocate one price to land and building.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const fvLand = r.money(80000, 300000, 5000);
      const fvBldg = r.money(200000, 700000, 5000);
      const price = Math.round(((fvLand + fvBldg) * r.int(85, 98)) / 100 / 100000) * 100000;
      const [land, bldg] = allocate(price, [fvLand, fvBldg]) as [number, number];
      return {
        intro: [{ t: 'p', text: `${r.pick(FIRMS)} pays ${$(price)} for land and a building. Appraised fair values: land ${$(fvLand)}, building ${$(fvBldg)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'land', label: 'Cost assigned to land', answer: land, tolerance: 100, mistakes: [{ value: fvLand, message: 'Allocate the price paid, not the appraised value.' }] },
            { id: 'bldg', label: 'Cost assigned to the building', answer: bldg, tolerance: 100 },
          ],
        },
        hints: ['Share = fair value of the asset ÷ total fair value.', 'Multiply each share by the price paid.'],
      };
    },
  },
  {
    id: 'm9.three-methods',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Three depreciation methods',
    summary: 'Straight-line, units of output and double-declining balance.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const a = asset(r);
      const totalUnits = r.int(5, 20) * 10000;
      const u1 = Math.round((totalUnits / a.lifeYears) * (r.int(70, 130) / 100) / 100) * 100;
      const u2 = Math.round((totalUnits / a.lifeYears) * (r.int(70, 130) / 100) / 100) * 100;
      const sl = depreciationSchedule(a);
      const units = depreciationSchedule({ ...a, method: 'units_of_output', totalUnits }, { unitsByYear: [u1, u2] });
      const ddb = depreciationSchedule({ ...a, method: 'declining_balance', factor: 2 });
      return {
        intro: [{ t: 'p', text: `On January 1 ${a.firm} buys a machine for ${$(a.cost)}. Salvage value ${$(a.salvage)}; useful life ${a.lifeYears} years or ${totalUnits.toLocaleString('en-US')} units. It produces ${u1.toLocaleString('en-US')} units in year 1 and ${u2.toLocaleString('en-US')} in year 2.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'sl', label: 'Straight-line depreciation each year', answer: sl[0]!.depreciation, mistakes: [{ value: Math.round(a.cost / a.lifeYears), message: 'Subtract salvage value first.' }] },
            { id: 'u2', label: 'Units of output, year 2', answer: units[1]!.depreciation, tolerance: 1 },
            { id: 'd1', label: 'Double-declining balance, year 1', answer: ddb[0]!.depreciation, mistakes: [{ value: Math.round(((a.cost - a.salvage) * 2) / a.lifeYears), message: 'Declining balance applies the rate to the full book value: do not subtract salvage.' }] },
            { id: 'd2', label: 'Double-declining balance, year 2', answer: ddb[1]!.depreciation, mistakes: [{ value: ddb[0]!.depreciation, message: 'In year 2 the rate applies to the lower book value (cost − year 1 depreciation).' }] },
            { id: 'bv', label: 'Book value at the end of year 2 (double-declining)', answer: ddb[1]!.bookValue },
          ],
        },
        hints: ['Straight-line: (cost − salvage) ÷ life.', 'Units: (cost − salvage) ÷ total units, times units this year.', `Double-declining rate = 2 ÷ ${a.lifeYears} = ${(200 / a.lifeYears).toFixed(1)}%, applied to the book value at the start of each year.`],
      };
    },
  },
  {
    id: 'm9.partial-year',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Partial-year depreciation',
    summary: 'An asset bought during the year.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const a = asset(r);
      const month = r.int(2, 11);
      const spec = { ...a, inService: `2026-${String(month).padStart(2, '0')}-01` };
      const sl = depreciationSchedule(spec);
      const ddb = depreciationSchedule({ ...spec, method: 'declining_balance', factor: 2 });
      return {
        intro: [{ t: 'p', text: `${a.firm} (December year end) buys equipment on ${MONTHS[month - 1]} 1, 2026, for ${$(a.cost)}: salvage ${$(a.salvage)}, life ${a.lifeYears} years.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'sl1', label: 'Straight-line depreciation for 2026', answer: sl[0]!.depreciation, mistakes: [{ value: sl[1]!.depreciation, message: `That is a full year. The asset was used for ${13 - month} months in 2026.` }] },
            { id: 'dd1', label: 'Double-declining depreciation for 2026', answer: ddb[0]!.depreciation },
            { id: 'dd2', label: 'Double-declining depreciation for 2027', answer: ddb[1]!.depreciation },
          ],
        },
        hints: [`Months used in 2026: ${MONTHS[month - 1]} through December.`, 'Multiply a full year’s depreciation by months ÷ 12.', 'In 2027 double-declining uses a full year on the book value at January 1, 2027.'],
      };
    },
  },
  {
    id: 'm9.record-disposal',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Record a disposal',
    summary: 'Update depreciation, then remove the asset.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const a = asset(r);
      const years = r.int(1, a.lifeYears - 2);
      const month = r.int(3, 10);
      const endOfMonth = new Date(Date.UTC(2026 + years, month, 0)).toISOString().slice(0, 10);
      const yearStartAccum = accumulatedThrough(a, `${2025 + years}-12-31`);
      const accum = accumulatedThrough(a, endOfMonth);
      const catchUp = accum - yearStartAccum;
      const bv = a.cost - accum;
      const proceeds = Math.max(0, bv + r.pick([-1, 1]) * r.money(500, 5000, 100));
      const d = disposal({ cost: a.cost, accumulated: accum, proceeds });
      const tasks: JournalTask[] = [
        { id: 'd1', date: endOfMonth, prompt: `Record depreciation for ${month} months of ${2026 + years} (straight-line: ${$(a.cost)} cost, ${$(a.salvage)} salvage, ${a.lifeYears} years).`, key: { lines: [dr('depreciation_expense', catchUp, 'Depreciation is brought up to the date of sale first.'), cr('accum_dep_equipment', catchUp)] } },
        {
          id: 'd2',
          date: endOfMonth,
          prompt: `Sell the equipment for ${$(proceeds)} cash. Accumulated depreciation is now ${$(accum)}.`,
          key: {
            lines: [
              ...(proceeds > 0 ? [dr('cash', proceeds)] : []),
              dr('accum_dep_equipment', accum, 'Remove all the accumulated depreciation on this asset.'),
              ...(d.gainLoss < 0 ? [dr('loss_on_disposal', -d.gainLoss, `Cash ${$(proceeds)} is less than book value ${$(bv)}.`)] : []),
              cr('equipment', a.cost, 'Remove the asset at its original cost.'),
              ...(d.gainLoss > 0 ? [cr('gain_on_disposal', d.gainLoss, `Cash ${$(proceeds)} is more than book value ${$(bv)}.`)] : []),
            ],
          },
        },
      ];
      return { intro: [{ t: 'p', text: `${a.firm} bought equipment on January 1, 2026, and depreciation was recorded through December 31, ${2025 + years}. It sells the equipment at the end of ${MONTHS[month - 1]} ${2026 + years}.` }], spec: { kind: 'journal', chartTemplate: 'service', entries: tasks }, hints: ['Step 1: depreciation for the part of the year before the sale.', 'Step 2: remove cost and accumulated depreciation; record cash; the difference from book value is a gain or loss.'] };
    },
  },
  {
    id: 'm9.revision',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Revising estimates and impairment',
    summary: 'Prospective changes; the recoverability test.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const a = asset(r);
      const used = r.int(2, a.lifeYears - 1);
      const bv = a.cost - depreciationSchedule(a)[used - 1]!.accumulated;
      const remaining = r.int(2, 8);
      const newSalvage = r.money(0, Math.floor(bv / 100 / 4), 500);
      const carrying = r.money(60000, 200000, 1000);
      const fv = carrying - r.money(5000, 40000, 1000);
      const ucf = carrying + r.pick([-1, 1]) * r.money(2000, 20000, 1000);
      const imp = impairment({ carrying, undiscountedCashFlows: ucf, fairValue: fv });
      return {
        intro: [
          { t: 'p', text: `${a.firm} has used a ${$(a.cost)} machine (straight-line, ${$(a.salvage)} salvage, ${a.lifeYears}-year life) for ${used} full years. It now expects the machine to last ${remaining} more years with a salvage value of ${$(newSalvage)}.` },
          { t: 'p', text: `Separately, a production line has a carrying amount of ${$(carrying)}. Its expected undiscounted future cash flows are ${$(ucf)} and its fair value is ${$(fv)}.` },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'bv', label: 'Book value of the machine now', answer: bv },
            { id: 'rev', label: 'Revised annual depreciation', answer: revisedDepreciation({ bookValue: bv, newSalvage, remainingYears: remaining }), tolerance: 1, mistakes: [{ value: Math.round((a.cost - newSalvage) / (used + remaining)), message: 'Do not start over from cost: spread the remaining book value (less new salvage) over the remaining years.' }] },
            { id: 'imp', label: 'Impairment loss on the production line (0 if none)', answer: imp.loss, mistakes: imp.impaired ? [{ value: carrying - ucf, message: 'The loss is measured against fair value, not undiscounted cash flows.' }] : [{ value: carrying - fv, message: 'First test recoverability: cash flows exceed the carrying amount, so there is no impairment.' }] },
          ],
        },
        hints: ['Revised depreciation = (book value − new salvage) ÷ remaining life.', 'Impaired only if carrying amount > undiscounted cash flows; then loss = carrying amount − fair value.'],
      };
    },
  },
  {
    id: 'm9.intangibles',
    moduleId: 'm9',
    stage: 'guided',
    title: 'Intangible assets',
    summary: 'Patents, goodwill, R&D and impairment.',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Choose the best answer.' }], spec: { kind: 'choice', questions: rng(seed).sample(INTANGIBLE_QUESTIONS, 5) }, hints: ['Research and development is always expensed; only purchased intangibles and legal costs are capitalized.', 'Impairment: first compare carrying amount with undiscounted cash flows.'] };
    },
  },
  {
    id: 'm9.case.schedule',
    moduleId: 'm9',
    stage: 'case',
    title: 'Case: a full depreciation schedule',
    summary: 'Choose figures from straight-line and double-declining schedules.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x3c6ef372);
      const a = asset(r);
      const month = r.int(1, 12);
      const spec = { ...a, inService: `2026-${String(month).padStart(2, '0')}-01` };
      const sl = depreciationSchedule(spec);
      const ddb = depreciationSchedule({ ...spec, method: 'declining_balance', factor: 2 });
      const proceeds = r.money(1000, Math.max(1000, Math.floor(ddb[2]!.bookValue / 100)), 100);
      return {
        intro: [{ t: 'p', text: `${a.firm} places a ${$(a.cost)} asset in service on ${MONTHS[month - 1]} 1, 2026 (December year end). Salvage ${$(a.salvage)}; life ${a.lifeYears} years.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'sl3', label: 'Straight-line accumulated depreciation at December 31, 2028', answer: sl[2]!.accumulated },
            { id: 'dd3', label: 'Double-declining depreciation for 2028', answer: ddb[2]!.depreciation },
            { id: 'bv3', label: 'Double-declining book value at December 31, 2028', answer: ddb[2]!.bookValue },
            { id: 'gl', label: `Gain (+) or loss (−) if sold for ${$(proceeds)} on December 31, 2028 (double-declining records)`, answer: disposal({ cost: a.cost, accumulated: ddb[2]!.accumulated, proceeds }).gainLoss },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm9.case.patent',
    moduleId: 'm9',
    stage: 'case',
    title: 'Case: acquire and amortize a patent',
    summary: 'Journalize the purchase and the first year’s amortization.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x6a09e667);
      const cost = r.money(20000, 150000, 1000);
      const legal = r.int(10, 20);
      const useful = r.int(4, 12);
      const life = Math.min(legal, useful);
      const amort = Math.round(cost / life);
      const firm = r.pick(FIRMS);
      const tasks: JournalTask[] = [
        { id: 'p1', date: '2026-01-02', prompt: `${firm} buys a patent for ${$(cost)} cash. It has ${legal} years of legal life left and is expected to be useful for ${useful} years.`, key: { lines: [dr('patents', cost, 'A purchased patent is recorded at cost.'), cr('cash', cost)] } },
        { id: 'p2', date: '2026-12-31', prompt: 'Record amortization for 2026 (straight-line, no residual value).', key: { lines: [dr('amortization_expense', amort, `Cost ÷ the shorter of legal and useful life (${life} years).`), cr('accum_amort_patents', amort, 'A contra asset keeps the patent’s cost visible.')] } },
      ];
      return { intro: [{ t: 'p', text: 'Record each transaction.' }], spec: { kind: 'journal', chartTemplate: 'service', entries: tasks }, hints: [] };
    },
  },
];
