/** Module 11: Stockholders’ equity, paid-in capital. Original text and examples. */
import { allocateDividend, annualPreferredDividend, bookValuePerShare, formatMoney, treasuryReissue } from '@ledgerlab/engine';
import type { ClassifyItem, KeyLine } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m);
const n = (x: number) => x.toLocaleString('en-US');
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });
const CORPS = ['Aurora Solar Inc.', 'Kestrel Software Corp.', 'Riverbend Foods Inc.', 'Summit Medical Devices Corp.', 'Coastal Freight Inc.', 'Evergreen Outdoor Corp.'];

const corpLesson: Lesson = {
  id: 'm11.corporations',
  moduleId: 'm11',
  kind: 'concept',
  title: 'Corporations and capital stock',
  minutes: 11,
  blocks: [
    { t: 'p', text: 'A **corporation** is a legal entity separate from its owners, the **stockholders**. Advantages: limited liability, easy transfer of ownership, continuous life, access to capital. Disadvantages: corporate income is taxed, and dividends are taxed again to stockholders (**double taxation**), plus more regulation.' },
    { t: 'p', text: 'Stockholders’ equity has two main sources: **paid-in capital** (what stockholders invested) and **retained earnings** (income kept in the business).' },
    { t: 'list', items: ['**Authorized** shares: the maximum the charter allows.', '**Issued** shares: sold to stockholders so far.', '**Outstanding** shares: issued shares still held by stockholders (issued − treasury shares).'] },
    { t: 'p', text: '**Par value** is a legal amount per share with no connection to market value. Common Stock is credited for par; anything received above par goes to **Additional Paid-in Capital**.' },
    { t: 'entry', caption: 'Issue 10,000 shares of $1 par common stock at $18', lines: [{ account: 'Cash', debit: 180000 * K }, { account: 'Common Stock', credit: 10000 * K }, { account: 'Additional Paid-in Capital, Common', credit: 170000 * K }] },
    { t: 'callout', tone: 'tip', text: 'Stock issued for land or services is recorded at the fair value of what is received or given, whichever is more clearly determinable.' },
  ],
};

const preferredLesson: Lesson = {
  id: 'm11.preferred',
  moduleId: 'm11',
  kind: 'concept',
  title: 'Preferred stock and cash dividends',
  minutes: 11,
  blocks: [
    { t: 'p', text: '**Preferred stock** has priority over common stock for dividends (and for assets in liquidation), but usually no vote. Its dividend is stated as a percentage of par or a dollar amount per share.' },
    { t: 'p', text: '**Cumulative** preferred: dividends not paid in a year become **dividends in arrears**, which must be paid before common stockholders get anything. Arrears are disclosed in the notes; they are not a liability until declared.' },
    {
      t: 'table',
      head: ['Date', 'What happens', 'Entry'],
      rows: [['Declaration date', 'The board declares a dividend: it becomes a liability', 'Dividends (or Retained Earnings) / Dividends Payable'], ['Date of record', 'Who owns the shares on this date gets the dividend', 'None'], ['Payment date', 'Cash is paid', 'Dividends Payable / Cash']],
    },
    { t: 'callout', tone: 'key', title: 'Example', text: 'With 10,000 shares of 6%, $100 par cumulative preferred two years in arrears, a $200,000 dividend goes $120,000 to arrears, $60,000 to this year’s preferred and only $20,000 to common.' },
  ],
};

const treasuryLesson: Lesson = {
  id: 'm11.treasury',
  moduleId: 'm11',
  kind: 'concept',
  title: 'Treasury stock and book value per share',
  minutes: 11,
  blocks: [
    { t: 'p', text: '**Treasury stock** is the company’s own stock bought back and not retired. Under the cost method it is recorded at cost in a **contra equity** account. It is not an asset, has no vote and gets no dividends.' },
    { t: 'entry', caption: 'Buy back 1,000 shares at $30', lines: [{ account: 'Treasury Stock', debit: 30000 * K }, { account: 'Cash', credit: 30000 * K }] },
    { t: 'entry', caption: 'Reissue 400 of them at $36', lines: [{ account: 'Cash', debit: 14400 * K }, { account: 'Treasury Stock', credit: 12000 * K }, { account: 'Additional Paid-in Capital, Treasury Stock', credit: 2400 * K }] },
    { t: 'p', text: 'Reissuing below cost debits Paid-in Capital from Treasury Stock up to its balance, then Retained Earnings. A company never reports a gain or loss on its own stock.' },
    { t: 'p', text: '**Book value per share** = (total stockholders’ equity − preferred claims) ÷ common shares outstanding. Preferred claims are usually the call or liquidation price plus any dividends in arrears.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm11.worked',
  moduleId: 'm11',
  kind: 'worked_example',
  title: 'Worked example: the stockholders’ equity section',
  minutes: 9,
  blocks: [
    { t: 'p', text: 'Kestrel Software Corp., December 31:' },
    {
      t: 'table',
      head: ['Stockholders’ equity', 'Amount'],
      numeric: [1],
      rows: [
        ['Preferred stock, 6%, $100 par, 5,000 shares issued and outstanding', '$500,000'],
        ['Common stock, $1 par, 90,000 shares issued, 80,000 outstanding', '$90,000'],
        ['Additional paid-in capital, common', '$1,260,000'],
        ['Paid-in capital from treasury stock', '$15,000'],
        ['**Total paid-in capital**', '**$1,865,000**'],
        ['Retained earnings', '$935,000'],
        ['Less: treasury stock, 10,000 shares at cost', '($300,000)'],
        ['**Total stockholders’ equity**', '**$2,500,000**'],
      ],
    },
    { t: 'p', text: 'Book value per common share = ($2,500,000 − $500,000 preferred) ÷ 80,000 outstanding = **$25.00**.' },
  ],
};

// ── Generators ─────────────────────────────────────────────────────

function prefTerms(r: Rng) {
  return { shares: r.int(2, 20) * 1000, par: r.pick([25, 50, 100]) * K, rateBp: r.pick([400, 500, 600, 700, 800]), cumulative: r.next() < 0.6, yearsInArrears: r.int(0, 2) };
}

const EQUITY_PLACES = [
  { id: 'paid_in', label: 'Paid-in capital' },
  { id: 'retained', label: 'Retained earnings' },
  { id: 'contra', label: 'Deducted from equity' },
  { id: 'not_equity', label: 'Not stockholders’ equity' },
];
const EQUITY_ITEMS: ClassifyItem[] = [
  { id: 'e1', text: 'Common Stock', correct: 'paid_in' },
  { id: 'e2', text: 'Additional Paid-in Capital, Preferred', correct: 'paid_in' },
  { id: 'e3', text: 'Paid-in Capital from Treasury Stock', correct: 'paid_in', explain: 'Reissuing treasury stock above cost increases paid-in capital, not income.' },
  { id: 'e4', text: 'Treasury Stock', correct: 'contra', explain: 'Treasury stock reduces total equity; it is not an asset.' },
  { id: 'e5', text: 'Dividends Payable', correct: 'not_equity', explain: 'A declared dividend is a current liability.' },
  { id: 'e6', text: 'Common Stock Dividends Distributable', correct: 'paid_in', explain: 'Shares to be issued for a declared stock dividend: paid-in capital, not a liability.' },
  { id: 'e7', text: 'Income kept in the business since incorporation, less dividends', correct: 'retained' },
  { id: 'e8', text: 'Dividends in arrears on cumulative preferred stock', correct: 'not_equity', explain: 'Not recorded until declared; disclosed in the notes.' },
  { id: 'e9', text: 'Preferred Stock', correct: 'paid_in' },
];

export const M11_LESSONS: Lesson[] = [corpLesson, preferredLesson, treasuryLesson, workedLesson];

export const M11_EXERCISES: Exercise[] = [
  {
    id: 'm11.issue',
    moduleId: 'm11',
    stage: 'guided',
    title: 'Issue stock',
    summary: 'Common and preferred, for cash and for land.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const sh = r.int(5, 50) * 1000;
      const par = r.pick([0.1, 1, 5, 10]) * K;
      const price = par + r.int(2, 40) * K;
      const pSh = r.int(1, 10) * 1000;
      const pPar = r.pick([50, 100]) * K;
      const pPrice = pPar + r.int(1, 8) * K;
      const landSh = r.int(1, 8) * 1000;
      const landFv = landSh * (price + r.int(-1, 2) * K);
      const tasks: JournalTask[] = [
        { id: 's1', date: '2026-02-01', prompt: `Issue ${n(sh)} shares of ${$(par)} par common stock for ${$(price)} a share.`, key: { lines: [dr('cash', sh * price), cr('common_stock', sh * par, 'Common Stock is credited for par value only.'), cr('apic_common', sh * (price - par), 'The amount above par.')] } },
        { id: 's2', date: '2026-03-01', prompt: `Issue ${n(pSh)} shares of ${$(pPar)} par preferred stock for ${$(pPrice)} a share.`, key: { lines: [dr('cash', pSh * pPrice), cr('preferred_stock', pSh * pPar), cr('apic_preferred', pSh * (pPrice - pPar))] } },
        { id: 's3', date: '2026-04-01', prompt: `Issue ${n(landSh)} common shares for land with an appraised fair value of ${$(landFv)} (the stock has no reliable market price yet).`, key: { lines: [dr('land', landFv, 'Record the land at its fair value.'), cr('common_stock', landSh * par), cr('apic_common', landFv - landSh * par)] } },
      ];
      return { intro: [{ t: 'p', text: `${r.pick(CORPS)} records its stock issues.` }], spec: { kind: 'journal', chartTemplate: 'corporation', entries: tasks }, hints: ['Credit the stock account for par × shares.', 'Credit Additional Paid-in Capital for the rest.'] };
    },
  },
  {
    id: 'm11.dividends',
    moduleId: 'm11',
    stage: 'guided',
    title: 'Preferred and common dividends',
    summary: 'Cumulative and noncumulative preferred stock.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const p = prefTerms(r);
      const annual = annualPreferredDividend(p);
      const total = Math.round((annual * (r.int(50, 400) / 100)) / 100000) * 100000;
      const a = allocateDividend(total, p);
      const other = allocateDividend(total, { ...p, cumulative: !p.cumulative });
      return {
        intro: [{ t: 'p', text: `${r.pick(CORPS)} has ${n(p.shares)} shares of ${p.rateBp / 100}%, ${$(p.par)} par, **${p.cumulative ? 'cumulative' : 'noncumulative'}** preferred stock. ${p.cumulative && p.yearsInArrears ? `Preferred dividends were not paid for the previous ${p.yearsInArrears} year${p.yearsInArrears > 1 ? 's' : ''}.` : 'Last year no dividends were paid.'} This year the board declares ${$(total)} in total.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'annual', label: 'Annual preferred dividend', answer: annual },
            { id: 'pref', label: 'Paid to preferred stockholders this year', answer: a.preferred, mistakes: other.preferred !== a.preferred ? [{ value: other.preferred, message: p.cumulative ? 'Cumulative preferred also receives dividends in arrears first.' : 'Noncumulative preferred has no claim to dividends skipped in earlier years.' }] : [] },
            { id: 'common', label: 'Paid to common stockholders', answer: a.common },
          ],
        },
        hints: ['Annual preferred dividend = shares × par × rate.', 'Cumulative: arrears first, then this year’s preferred, then common. Noncumulative: only this year’s preferred, then common.'],
      };
    },
  },
  {
    id: 'm11.treasury-entries',
    moduleId: 'm11',
    stage: 'guided',
    title: 'Treasury stock transactions',
    summary: 'Buy back and reissue above and below cost.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const sh = r.int(2, 20) * 100;
      const cost = r.int(15, 60) * K;
      const up = cost + r.int(2, 10) * K;
      const down = cost - r.int(2, Math.max(3, Math.floor(cost / K / 3))) * K;
      const s1 = Math.round(sh * 0.4);
      const s2 = Math.round(sh * 0.4);
      const a = treasuryReissue({ shares: s1, costPerShare: cost, pricePerShare: up, apicTreasuryBalance: 0 });
      const b = treasuryReissue({ shares: s2, costPerShare: cost, pricePerShare: down, apicTreasuryBalance: a.apicTreasury });
      const tasks: JournalTask[] = [
        { id: 't1', date: '2026-05-01', prompt: `Buy back ${n(sh)} of the company’s own common shares at ${$(cost)} a share.`, key: { lines: [dr('treasury_stock', sh * cost, 'Recorded at cost in a contra equity account.'), cr('cash', sh * cost)] } },
        { id: 't2', date: '2026-07-01', prompt: `Reissue ${n(s1)} treasury shares at ${$(up)} a share.`, key: { lines: [dr('cash', a.cash), cr('treasury_stock', a.treasury, 'Remove the shares at what they cost.'), cr('apic_treasury', a.apicTreasury, 'The excess is paid-in capital, never a gain.')] } },
        {
          id: 't3',
          date: '2026-09-01',
          prompt: `Reissue ${n(s2)} treasury shares at ${$(down)} a share.`,
          key: { lines: [dr('cash', b.cash), ...(b.apicTreasury ? [dr('apic_treasury', -b.apicTreasury, 'Use up paid-in capital from earlier treasury reissues first.')] : []), ...(b.retainedEarnings ? [dr('retained_earnings', -b.retainedEarnings, 'Any remaining shortfall reduces retained earnings, never a loss.')] : []), cr('treasury_stock', b.treasury)] },
        },
      ];
      return { intro: [{ t: 'p', text: `${r.pick(CORPS)} uses the cost method for treasury stock.` }], spec: { kind: 'journal', chartTemplate: 'corporation', entries: tasks }, hints: ['Treasury Stock is debited and credited at cost.', 'Above cost: credit Paid-in Capital, Treasury Stock. Below cost: debit it up to its balance, then Retained Earnings.'] };
    },
  },
  {
    id: 'm11.equity-items',
    moduleId: 'm11',
    stage: 'guided',
    title: 'Where does it go?',
    summary: 'Classify items in the stockholders’ equity section.',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Classify each item.' }], spec: { kind: 'classify', categories: EQUITY_PLACES, items: rng(seed).sample(EQUITY_ITEMS, 6) }, hints: ['Paid-in capital comes from stockholders; retained earnings from income.', 'Declared dividends are liabilities; arrears are only disclosed.'] };
    },
  },
  {
    id: 'm11.case.section',
    moduleId: 'm11',
    stage: 'case',
    title: 'Case: prepare the equity section',
    summary: 'Totals and book value per share.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x82efa98e);
      const pSh = r.int(1, 10) * 1000;
      const pPar = r.pick([50, 100]) * K;
      const pref = pSh * pPar;
      const cPar = r.pick([1, 5, 10]) * K;
      const issued = r.int(40, 200) * 1000;
      const tSh = r.int(1, 10) * 1000;
      const tCost = r.int(12, 50) * K;
      const apic = issued * r.int(5, 30) * K;
      const re = r.money(100000, 900000, 1000);
      const treasury = tSh * tCost;
      const paidIn = pref + issued * cPar + apic;
      const total = paidIn + re - treasury;
      return {
        intro: [
          { t: 'list', items: [`Preferred stock, ${$(pPar)} par, ${n(pSh)} shares issued and outstanding (no dividends in arrears).`, `Common stock, ${$(cPar)} par, ${n(issued)} shares issued.`, `Additional paid-in capital, common: ${$(apic)}.`, `Retained earnings: ${$(re)}.`, `Treasury stock: ${n(tSh)} common shares bought back at ${$(tCost)} each.`] },
          { t: 'p', text: 'Preferred claims equal par value.' },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'pic', label: 'Total paid-in capital', answer: paidIn },
            { id: 'tot', label: 'Total stockholders’ equity', answer: total, mistakes: [{ value: total + 2 * treasury, message: 'Treasury stock is deducted, not added.' }] },
            { id: 'out', label: 'Common shares outstanding', answer: issued - tSh, isMoney: false },
            { id: 'bv', label: 'Book value per common share', answer: bookValuePerShare({ totalEquity: total, preferredClaims: pref, commonShares: issued - tSh }), tolerance: 1, mistakes: [{ value: Math.round((total - pref) / issued), message: 'Divide by shares outstanding, not shares issued.' }] },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm11.case.cash-dividend',
    moduleId: 'm11',
    stage: 'case',
    title: 'Case: declare and pay a dividend',
    summary: 'Declaration, record date and payment.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x3f84d5b5);
      const shares = r.int(20, 200) * 1000;
      const per = r.pick([0.25, 0.4, 0.5, 0.75, 1, 1.2]) * K;
      const amt = Math.round(shares * per);
      const tasks: JournalTask[] = [
        { id: 'c1', date: '2026-11-15', prompt: `The board declares a cash dividend of ${$(per)} a share on the ${n(shares)} common shares outstanding, to stockholders of record on December 1, payable December 20.`, key: { lines: [dr('dividends', amt, 'Declaring a dividend reduces retained earnings (through the Dividends account).'), cr('dividends_payable', amt, 'A declared dividend is a legal liability.')] } },
        { id: 'c2', date: '2026-12-20', prompt: 'Pay the dividend. (No entry is needed on the date of record.)', key: { lines: [dr('dividends_payable', amt), cr('cash', amt)] } },
      ];
      return { intro: [{ t: 'p', text: `${r.pick(CORPS)}:` }], spec: { kind: 'journal', chartTemplate: 'corporation', entries: tasks }, hints: [] };
    },
  },
];
