/** Appendix A: Time value of money. Original text and examples. */
import { annuityPayment, bondPrice, formatMoney, futureValue, futureValueOfAnnuity, presentValue, presentValueOfAnnuity, pvAnnuityFactor, pvFactor } from '@ledgerlab/engine';
import { rng } from './rng';
import type { Exercise, Lesson } from './types';

const $ = (m: number) => formatMoney(m);
const pct = (r: number) => `${+(r * 100).toFixed(2)}%`;

const conceptLesson: Lesson = {
  id: 'appA.concepts',
  moduleId: 'appA',
  kind: 'concept',
  title: 'Future and present value',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'A dollar today is worth more than a dollar later, because today’s dollar can earn interest. **Compound interest** earns interest on past interest.' },
    {
      t: 'table',
      head: ['Question', 'Formula', 'Example at 8% for 3 years'],
      rows: [
        ['What will $1 today grow to? (**future value**)', '(1 + i)ⁿ', '$1,000 → $1,259.71'],
        ['What is $1 later worth today? (**present value**)', '1 ÷ (1 + i)ⁿ', '$1,000 in 3 years → $793.83 today'],
        ['What is a series of equal payments worth today? (**PV of an annuity**)', '[1 − (1 + i)⁻ⁿ] ÷ i', '$1,000 a year for 3 years → $2,577.10'],
        ['What will equal deposits grow to? (**FV of an annuity**)', '[(1 + i)ⁿ − 1] ÷ i', '$1,000 a year for 3 years → $3,246.40'],
      ],
    },
    { t: 'callout', tone: 'key', title: 'Match the rate to the period', text: 'If payments are semiannual, use half the annual rate and twice the number of years. Monthly: rate ÷ 12, periods × 12.' },
    { t: 'p', text: 'In these lessons an **annuity** means an ordinary annuity: payments at the **end** of each period. LedgerLab computes with full precision; answers from printed tables, whose factors are rounded, can differ by a few cents.' },
  ],
};

const usesLesson: Lesson = {
  id: 'appA.uses',
  moduleId: 'appA',
  kind: 'concept',
  title: 'Where accounting uses present value',
  minutes: 8,
  blocks: [
    {
      t: 'list',
      items: [
        '**Bond prices** (Module 10): PV of face value + PV of the interest annuity, at the market rate.',
        '**Installment notes and loans**: the payment is the amount whose PV annuity equals the principal.',
        '**Lease liabilities**: the PV of the lease payments.',
        '**Notes receivable or payable without stated interest**: recorded at their present value; the difference is interest.',
        '**Impairment and fair value** estimates often discount expected cash flows.',
      ],
    },
  ],
};

const workedLesson: Lesson = {
  id: 'appA.worked',
  moduleId: 'appA',
  kind: 'worked_example',
  title: 'Worked example: saving and borrowing',
  minutes: 9,
  blocks: [
    {
      t: 'steps',
      steps: [
        { title: 'A single deposit', body: [{ t: 'p', text: 'Deposit $5,000 at 6% compounded annually for 4 years: $5,000 × 1.06⁴ = $5,000 × 1.26248 = **$6,312.38**.' }] },
        { title: 'How much to set aside now', body: [{ t: 'p', text: 'To have $20,000 in 5 years at 7%: $20,000 × 1 ÷ 1.07⁵ = $20,000 × 0.71299 = **$14,259.72**.' }] },
        { title: 'A loan payment', body: [{ t: 'p', text: 'Borrow $15,000 at 9% for 3 years, annual payments. PV annuity factor (9%, 3) = 2.53129. Payment = $15,000 ÷ 2.53129 = **$5,925.82**.' }] },
      ],
    },
  ],
};

export const APPA_LESSONS: Lesson[] = [conceptLesson, usesLesson, workedLesson];

export const APPA_EXERCISES: Exercise[] = [
  {
    id: 'appA.single',
    moduleId: 'appA',
    stage: 'guided',
    title: 'Single amounts',
    summary: 'Future and present value of one amount.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const amount = r.money(1000, 50000, 100);
      const rate = r.pick([0.04, 0.05, 0.06, 0.08, 0.1, 0.12]);
      const n = r.int(2, 10);
      const target = r.money(5000, 80000, 500);
      return {
        intro: [{ t: 'p', text: `Interest is compounded annually. Answers within $1 of the exact amount are accepted.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'fv', label: `Future value of ${$(amount)} invested for ${n} years at ${pct(rate)}`, answer: futureValue(amount, rate, n), tolerance: 100, mistakes: [{ value: Math.round(amount * (1 + rate * n)), message: 'That is simple interest. Compound: multiply by (1 + rate) for each year.' }] },
            { id: 'pv', label: `Amount to invest today to have ${$(target)} in ${n} years at ${pct(rate)}`, answer: presentValue(target, rate, n), tolerance: 100 },
          ],
        },
        hints: ['Future value = amount × (1 + i)ⁿ.', 'Present value = amount ÷ (1 + i)ⁿ.'],
      };
    },
  },
  {
    id: 'appA.annuity',
    moduleId: 'appA',
    stage: 'guided',
    title: 'Annuities',
    summary: 'Present and future value of equal payments.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const pay = r.money(500, 10000, 50);
      const rate = r.pick([0.04, 0.05, 0.06, 0.08, 0.1]);
      const n = r.int(3, 12);
      return {
        intro: [{ t: 'p', text: `Equal payments of ${$(pay)} at the end of each year for ${n} years, at ${pct(rate)}. Answers within $1 are accepted.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'pva', label: 'Present value of the payments', answer: presentValueOfAnnuity(pay, rate, n), tolerance: 100, mistakes: [{ value: pay * n, message: 'That ignores interest: discount each payment.' }] },
            { id: 'fva', label: 'Future value of the payments at the end of the last year', answer: futureValueOfAnnuity(pay, rate, n), tolerance: 100 },
          ],
        },
        hints: [`PV annuity factor = [1 − (1 + i)⁻ⁿ] ÷ i = ${pvAnnuityFactor(rate, n).toFixed(5)}.`, 'FV annuity factor = [(1 + i)ⁿ − 1] ÷ i.'],
      };
    },
  },
  {
    id: 'appA.case.apply',
    moduleId: 'appA',
    stage: 'case',
    title: 'Case: loans and bond prices',
    summary: 'Use present value in accounting decisions.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x243f6a88);
      const loan = r.money(10000, 80000, 1000);
      const rate = r.pick([0.06, 0.07, 0.08, 0.09]);
      const n = r.int(3, 8);
      const face = r.pick([100000, 200000, 500000]) * 100;
      const statedBp = r.pick([600, 800, 1000]);
      const marketBp = statedBp + r.pick([-200, 200]);
      const years = r.pick([5, 10]);
      const lump = r.money(20000, 90000, 1000);
      const m = r.int(2, 6);
      return {
        intro: [
          { t: 'p', text: `1. A ${$(loan)} loan at ${pct(rate)} is repaid in ${n} equal annual payments at year end.` },
          { t: 'p', text: `2. ${$(face)} of ${years}-year, ${statedBp / 100}% bonds pay interest semiannually; the market rate is ${marketBp / 100}%.` },
          { t: 'p', text: `3. A customer offers either ${$(lump)} in ${m} years or ${$(Math.round(lump * pvFactor(rate, m) / 100) * 100 - 50000)} today; the company can earn ${pct(rate)}.` },
          { t: 'p', text: 'Answers within $2 are accepted.' },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'pay', label: '1. Annual payment', answer: annuityPayment(loan, rate, n), tolerance: 200 },
            { id: 'price', label: '2. Issue price of the bonds', answer: bondPrice({ face, statedBp, marketBp, years, paymentsPerYear: 2 }).price, tolerance: 200 },
            { id: 'pvl', label: `3. Present value of ${$(lump)} in ${m} years`, answer: presentValue(lump, rate, m), tolerance: 200 },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'appA.case.compare',
    moduleId: 'appA',
    stage: 'case',
    title: 'Case: comparing payment plans',
    summary: 'Which offer is worth more today?',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x13198a2e);
      const rate = r.pick([0.05, 0.06, 0.08, 0.1]);
      const n = r.int(3, 8);
      const pay = r.money(2000, 15000, 100);
      const lumpYears = r.int(2, 6);
      const lump = Math.round((pay * n * r.int(80, 110)) / 100 / 10000) * 10000;
      const now = Math.round((presentValueOfAnnuity(pay, rate, n) * r.int(85, 105)) / 100 / 10000) * 10000;
      const pvA = now;
      const pvB = presentValueOfAnnuity(pay, rate, n);
      const pvC = presentValue(lump, rate, lumpYears);
      const best = Math.max(pvA, pvB, pvC);
      return {
        intro: [
          { t: 'p', text: `A company selling a piece of land is offered three ways to be paid. It can earn ${pct(rate)} a year on its money.` },
          { t: 'list', items: [`A: ${$(now)} cash today.`, `B: ${$(pay)} at the end of each year for ${n} years.`, `C: ${$(lump)} at the end of ${lumpYears} years.`] },
          { t: 'p', text: 'Answers within $2 are accepted.' },
        ],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'b', label: 'Present value of offer B', answer: pvB, tolerance: 200, mistakes: [{ value: pay * n, message: 'Discount the payments: money received later is worth less today.' }] },
            { id: 'c', label: 'Present value of offer C', answer: pvC, tolerance: 200 },
            { id: 'best', label: 'Present value of the best offer', answer: best, tolerance: 200 },
          ],
        },
        hints: [],
      };
    },
  },
];
