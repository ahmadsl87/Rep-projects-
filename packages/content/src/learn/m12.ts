/** Module 12: Income and changes in retained earnings. Original text and examples. */
import { earningsPerShare, formatMoney, stockDividend, weightedAverageShares } from '@ledgerlab/engine';
import type { ClassifyItem, KeyLine } from '@ledgerlab/grader';
import { rng } from './rng';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m);
const n = (x: number) => x.toLocaleString('en-US');
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });
const CORPS = ['Aurora Solar Inc.', 'Kestrel Software Corp.', 'Riverbend Foods Inc.', 'Summit Medical Devices Corp.', 'Coastal Freight Inc.', 'Evergreen Outdoor Corp.'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const incomeLesson: Lesson = {
  id: 'm12.income',
  moduleId: 'm12',
  kind: 'concept',
  title: 'Reporting the results of operations',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'Investors want to know which results will **continue**. The income statement therefore separates **income from continuing operations** from items that will not recur in the same way.' },
    {
      t: 'table',
      head: ['Item', 'Where it is reported'],
      rows: [
        ['Ordinary revenues and expenses, including unusual or infrequent gains and losses', 'Income from continuing operations (unusual items shown separately, before tax)'],
        ['**Discontinued operations**: a component disposed of or held for sale that is a strategic shift', 'After income from continuing operations, **net of tax**'],
        ['Unrealized gains and losses on available-for-sale debt securities, and some others', '**Other comprehensive income**, accumulated in equity (AOCI)'],
        ['Correction of an error in prior years’ statements', '**Prior-period adjustment** to beginning retained earnings, net of tax'],
        ['Change in accounting principle', 'Applied retrospectively: prior years are restated'],
        ['Change in estimate (e.g. useful life)', 'Prospectively, in ordinary income'],
      ],
    },
    { t: 'p', text: '**Comprehensive income** = net income + other comprehensive income. It may be reported in one continuous statement or in a separate statement right after the income statement.' },
  ],
};

const epsLesson: Lesson = {
  id: 'm12.eps',
  moduleId: 'm12',
  kind: 'concept',
  title: 'Earnings per share',
  minutes: 10,
  blocks: [
    { t: 'p', text: '**Basic EPS** = (net income − preferred dividends) ÷ weighted-average common shares outstanding. Subtract the preferred dividends for the year (declared, or the year’s cumulative dividend whether declared or not).' },
    { t: 'p', text: '**Weighted average**: weight each number of shares by the fraction of the year it was outstanding. Shares issued on April 1 count for 9/12 of the year.' },
    { t: 'callout', tone: 'key', title: 'Splits and stock dividends are retroactive', text: 'A stock split or stock dividend gives stockholders more shares without new money, so it is treated as if it had happened at the start of the year (and prior years’ EPS is restated).' },
    { t: 'p', text: 'Companies with convertible securities or stock options also report **diluted EPS**, which shows the effect if those were converted or exercised. EPS is reported for continuing operations, discontinued operations and net income.' },
  ],
};

const reLesson: Lesson = {
  id: 'm12.retained',
  moduleId: 'm12',
  kind: 'concept',
  title: 'Stock dividends, splits and retained earnings',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'A **stock dividend** distributes additional shares. It moves an amount from retained earnings to paid-in capital: total equity does not change, and nothing is paid out.' },
    { t: 'list', items: ['**Small** stock dividend (LedgerLab uses under 20%): at **market value**.', '**Large** stock dividend: at **par value**.'] },
    { t: 'entry', caption: '10% stock dividend on 50,000 shares of $1 par; market price $15', lines: [{ account: 'Retained Earnings', debit: 75000 * K }, { account: 'Common Stock Dividends Distributable', credit: 5000 * K }, { account: 'Additional Paid-in Capital, Common', credit: 70000 * K }] },
    { t: 'entry', caption: 'Distribute the shares', lines: [{ account: 'Common Stock Dividends Distributable', debit: 5000 * K }, { account: 'Common Stock', credit: 5000 * K }] },
    { t: 'p', text: 'A **stock split** (for example 2-for-1) multiplies the shares and divides the par value; no entry is needed, only a memorandum note. Total equity, paid-in capital and retained earnings are unchanged.' },
    { t: 'p', text: 'The **statement of retained earnings** (or of stockholders’ equity): beginning balance, ± prior-period adjustments, + net income, − cash and stock dividends = ending balance.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm12.worked',
  moduleId: 'm12',
  kind: 'worked_example',
  title: 'Worked example: weighted shares and EPS',
  minutes: 8,
  blocks: [
    { t: 'p', text: 'Riverbend Foods Inc. had 100,000 common shares on January 1, issued 30,000 on April 1 and bought back 12,000 on October 1. Net income was $500,000; preferred dividends $60,000.' },
    {
      t: 'steps',
      steps: [
        { title: 'Weight the shares', body: [{ t: 'table', head: ['Shares', 'Months', 'Weighted'], numeric: [0, 1, 2], rows: [['100,000', '3', '25,000'], ['130,000', '6', '65,000'], ['118,000', '3', '29,500'], ['', '', '**119,500**']] }] },
        { title: 'EPS', body: [{ t: 'p', text: '($500,000 − $60,000) ÷ 119,500 = **$3.68** a share.' }] },
        { title: 'With a 2-for-1 split on July 1 instead of the buyback', body: [{ t: 'p', text: 'Double every earlier figure: 200,000 × 3/12 + 260,000 × 9/12 = 245,000 shares, so EPS = $440,000 ÷ 245,000 = **$1.80**.' }] },
      ],
    },
  ],
};

const PLACES = [
  { id: 'continuing', label: 'Income from continuing operations' },
  { id: 'discontinued', label: 'Discontinued operations (net of tax)' },
  { id: 'oci', label: 'Other comprehensive income' },
  { id: 'retained', label: 'Retained earnings directly' },
];
const ITEMS: ClassifyItem[] = [
  { id: 'r1', text: 'Loss on the sale of a whole business segment, part of a strategic shift', correct: 'discontinued' },
  { id: 'r2', text: 'Operating loss for the year of a segment classified as held for sale (strategic shift)', correct: 'discontinued' },
  { id: 'r3', text: 'A large loss from a flood, which is unusual and infrequent for the company', correct: 'continuing', explain: 'Unusual or infrequent items are shown separately within continuing operations; there is no “extraordinary” category under current US GAAP.' },
  { id: 'r4', text: 'Unrealized holding loss on available-for-sale debt securities', correct: 'oci' },
  { id: 'r5', text: 'Correction of an error: last year’s depreciation was understated', correct: 'retained', explain: 'A prior-period adjustment to beginning retained earnings.' },
  { id: 'r6', text: 'Gain on the sale of a used delivery truck', correct: 'continuing' },
  { id: 'r7', text: 'Cash dividends declared', correct: 'retained', explain: 'Dividends are a distribution of earnings, not an expense.' },
  { id: 'r8', text: 'Higher depreciation after revising a machine’s useful life', correct: 'continuing', explain: 'A change in estimate is prospective and part of ordinary income.' },
];

export const M12_LESSONS: Lesson[] = [incomeLesson, epsLesson, reLesson, workedLesson];

export const M12_EXERCISES: Exercise[] = [
  {
    id: 'm12.classify',
    moduleId: 'm12',
    stage: 'guided',
    title: 'Where is it reported?',
    summary: 'Continuing operations, discontinued operations, OCI or retained earnings.',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'Classify each item.' }], spec: { kind: 'classify', categories: PLACES, items: rng(seed).sample(ITEMS, 6) }, hints: ['Discontinued operations need the disposal of a component that is a strategic shift.', 'Error corrections bypass the income statement.'] };
    },
  },
  {
    id: 'm12.stock-dividend',
    moduleId: 'm12',
    stage: 'guided',
    title: 'Record a stock dividend',
    summary: 'Small (market value) or large (par value).',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const shares = r.int(20, 200) * 1000;
      const pctv = r.pick([5, 10, 15, 30, 50]);
      const par = r.pick([1, 5, 10]) * K;
      const mkt = par + r.int(3, 40) * K;
      const s = stockDividend({ sharesOutstanding: shares, percent: pctv, par, marketPrice: mkt });
      const tasks: JournalTask[] = [
        { id: 'd1', date: '2026-06-15', prompt: `Declare a ${pctv}% stock dividend on ${n(shares)} shares of ${$(par)} par common stock; the market price is ${$(mkt)}.`, key: { lines: [dr('retained_earnings', s.retainedEarnings, s.small ? 'A small stock dividend is recorded at market value.' : 'A large stock dividend is recorded at par value.'), cr('stock_dividends_distributable', s.commonStock, 'Par value of the shares to be issued: equity, not a liability.'), ...(s.apic ? [cr('apic_common', s.apic, 'Market value above par.')] : [])] } },
        { id: 'd2', date: '2026-07-01', prompt: 'Distribute the shares.', key: { lines: [dr('stock_dividends_distributable', s.commonStock), cr('common_stock', s.commonStock)] } },
      ];
      return { intro: [{ t: 'p', text: `${r.pick(CORPS)} (treat a stock dividend under 20% as small).` }], spec: { kind: 'journal', chartTemplate: 'corporation', entries: tasks }, hints: [`New shares = ${n(shares)} × ${pctv}%.`, 'Small: debit Retained Earnings at market value. Large: at par.'] };
    },
  },
  {
    id: 'm12.eps-calc',
    moduleId: 'm12',
    stage: 'guided',
    title: 'Weighted-average shares and EPS',
    summary: 'Share issues and buybacks during the year.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const beg = r.int(50, 400) * 1000;
      const m1 = r.int(2, 6);
      const m2 = r.int(m1 + 1, 11);
      const issue = r.int(5, 100) * 1000;
      const buy = r.int(2, Math.floor((beg + issue) / 4000)) * 1000;
      const ni = r.money(200000, 3000000, 1000);
      const pd = r.pick([0, r.money(10000, 100000, 1000)]);
      const w = weightedAverageShares({ yearStart: '2026-01-01', beginningShares: beg, changes: [{ date: `2026-${String(m1 + 1).padStart(2, '0')}-01`, kind: 'issue', shares: issue }, { date: `2026-${String(m2 + 1).padStart(2, '0')}-01`, kind: 'reacquire', shares: buy }] });
      const eps = earningsPerShare({ netIncome: ni, preferredDividends: pd, weightedShares: w });
      return {
        intro: [{ t: 'p', text: `${r.pick(CORPS)} had ${n(beg)} common shares outstanding on January 1. It issued ${n(issue)} shares on ${MONTHS[m1]} 1 and bought back ${n(buy)} shares on ${MONTHS[m2]} 1. Net income was ${$(ni)}; preferred dividends for the year were ${$(pd)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'w', label: 'Weighted-average common shares', answer: w, tolerance: 1, isMoney: false, mistakes: [{ value: beg + issue - buy, message: 'That is the year-end number. Weight each number of shares by the months it was outstanding.' }] },
            { id: 'eps', label: 'Basic earnings per share', answer: eps, tolerance: 1, mistakes: [{ value: Math.round(ni / w), message: 'Subtract preferred dividends: EPS is for common stockholders.' }] },
          ],
        },
        hints: ['List each period with its share count and months, multiply, add, divide by 12.', 'EPS = (net income − preferred dividends) ÷ weighted-average shares.'],
      };
    },
  },
  {
    id: 'm12.re-statement',
    moduleId: 'm12',
    stage: 'guided',
    title: 'Statement of retained earnings',
    summary: 'With a prior-period adjustment and both kinds of dividend.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const beg = r.money(200000, 900000, 1000);
      const ppaGross = r.money(5000, 40000, 1000);
      const taxBp = r.pick([2100, 2500]);
      const sign = r.pick([1, -1]);
      const ppa = sign * Math.round((ppaGross * (10000 - taxBp)) / 10000);
      const ni = r.money(50000, 400000, 1000);
      const cash = r.money(10000, 80000, 1000);
      const stock = r.money(5000, 60000, 1000);
      return {
        intro: [{ t: 'p', text: `Retained earnings at January 1 were reported as ${$(beg)}. During the year the company found that last year’s ${sign > 0 ? 'depreciation was overstated' : 'revenue was overstated'} by ${$(ppaGross)} (tax rate ${taxBp / 100}%). Net income for the year was ${$(ni)}; cash dividends ${$(cash)}; a small stock dividend was recorded at ${$(stock)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'adj', label: 'Prior-period adjustment, net of tax (+ or −)', answer: ppa, mistakes: [{ value: sign * ppaGross, message: 'Prior-period adjustments are reported net of tax.' }] },
            { id: 'begr', label: 'Beginning retained earnings, as restated', answer: beg + ppa },
            { id: 'end', label: 'Ending retained earnings', answer: beg + ppa + ni - cash - stock, mistakes: [{ value: beg + ppa + ni - cash, message: 'A stock dividend also reduces retained earnings.' }] },
          ],
        },
        hints: ['Overstated expense in a prior year → income was too low → add. Overstated revenue → subtract.', 'Net of tax = amount × (1 − tax rate).', 'Ending = restated beginning + net income − all dividends.'],
      };
    },
  },
  {
    id: 'm12.case.eps',
    moduleId: 'm12',
    stage: 'case',
    title: 'Case: EPS with a stock split',
    summary: 'Splits are retroactive.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x452821e6);
      const beg = r.int(50, 300) * 1000;
      const m1 = r.int(1, 5);
      const m2 = r.int(m1 + 1, 10);
      const issue = r.int(5, 80) * 1000;
      const ratio = r.pick([2, 3]);
      const ni = r.money(300000, 4000000, 1000);
      const pd = r.money(0, 80000, 1000);
      const w = weightedAverageShares({ yearStart: '2026-01-01', beginningShares: beg, changes: [{ date: `2026-${String(m1 + 1).padStart(2, '0')}-01`, kind: 'issue', shares: issue }, { date: `2026-${String(m2 + 1).padStart(2, '0')}-01`, kind: 'split', ratio }] });
      const noRetro = (beg * m1 + (beg + issue) * (m2 - m1) + (beg + issue) * ratio * (12 - m2)) / 12;
      return {
        intro: [{ t: 'p', text: `${r.pick(CORPS)} had ${n(beg)} shares on January 1, issued ${n(issue)} on ${MONTHS[m1]} 1, and declared a ${ratio}-for-1 stock split on ${MONTHS[m2]} 1. Net income ${$(ni)}; preferred dividends ${$(pd)}.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'end', label: 'Shares outstanding at year end', answer: (beg + issue) * ratio, isMoney: false },
            { id: 'w', label: 'Weighted-average shares', answer: w, tolerance: 1, isMoney: false, mistakes: [{ value: noRetro, message: 'Apply the split to all shares from the start of the year, not only from the split date.' }] },
            { id: 'eps', label: 'Basic EPS', answer: earningsPerShare({ netIncome: ni, preferredDividends: pd, weightedShares: w }), tolerance: 1 },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm12.case.equity-effects',
    moduleId: 'm12',
    stage: 'case',
    title: 'Case: effects on stockholders’ equity',
    summary: 'Cash dividend, stock dividend and split compared.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0xbe5466cf);
      const shares = r.int(20, 200) * 1000;
      const par = r.pick([1, 2, 5]) * K;
      const mkt = par + r.int(5, 40) * K;
      const pctv = r.pick([5, 10, 15]);
      const s = stockDividend({ sharesOutstanding: shares, percent: pctv, par, marketPrice: mkt });
      const cashPer = r.pick([0.2, 0.5, 1]) * K;
      return {
        intro: [{ t: 'p', text: `${r.pick(CORPS)} has ${n(shares)} shares of ${$(par)} par common stock outstanding; market price ${$(mkt)}. Consider separately: (a) a ${$(cashPer)} cash dividend per share; (b) a ${pctv}% stock dividend; (c) a 2-for-1 split.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'a', label: '(a) Change in total stockholders’ equity (declared and paid)', answer: -Math.round(shares * cashPer) },
            { id: 'b', label: '(b) Change in retained earnings', answer: -s.retainedEarnings },
            { id: 'b2', label: '(b) Change in total stockholders’ equity', answer: 0, mistakes: [{ value: -s.retainedEarnings, message: 'A stock dividend moves amounts within equity; the total does not change.' }] },
            { id: 'c', label: '(c) Par value per share after the split', answer: par / 2 },
          ],
        },
        hints: [],
      };
    },
  },
];
