/** Module 10: Liabilities. Original text and examples. */
import { bondPrice, bondRetirement, bondSchedule, formatMoney, installmentSchedule, payroll, type BondTerms, type PayrollRates } from '@ledgerlab/engine';
import type { ClassifyItem, KeyLine } from '@ledgerlab/grader';
import { rng, type Rng } from './rng';
import type { Exercise, JournalTask, Lesson } from './types';

const K = 100;
const $ = (m: number) => formatMoney(m);
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });
const FIRMS = ['Lakeshore Ceramics', 'Granite Peak Builders', 'Bluebird Cafés', 'Westfield Robotics', 'Harborview Hotels', 'Juniper Health'];

/** Rates used in this module's payroll exercises (stated to the student; not a specific tax year). */
const RATES: PayrollRates = { socialSecurityBp: 620, socialSecurityBase: 170_000_00, medicareBp: 145, futaBp: 60, futaBase: 7_000_00, sutaBp: 540, sutaBase: 7_000_00 };
const RATE_TEXT = 'Social Security 6.2% (on the first $170,000 a year), Medicare 1.45%, federal unemployment 0.6% and state unemployment 5.4% (each on the first $7,000 a year). These are illustrative rates; actual wage bases and state rates change every year.';

// ── Lessons ────────────────────────────────────────────────────────

const currentLesson: Lesson = {
  id: 'm10.current',
  moduleId: 'm10',
  kind: 'concept',
  title: 'Current liabilities',
  minutes: 11,
  blocks: [
    { t: 'p', text: '**Liabilities** are obligations to transfer assets or provide services in the future because of past events. **Current liabilities** are due within one year (or the operating cycle, if longer) and are usually paid from current assets.' },
    { t: 'list', items: ['Accounts payable and accrued liabilities (wages, interest, taxes)', 'Notes payable due within a year, and the **current portion of long-term debt**', 'Unearned revenue: customers paid in advance', 'Sales tax collected for the government', 'Payroll withholdings and payroll taxes'] },
    { t: 'h', text: 'Notes payable' },
    { t: 'p', text: 'A **note payable** is a written promise to pay principal plus interest. Interest = principal × annual rate × time. At year end, accrue interest for the months that have passed.' },
    { t: 'entry', caption: 'Nov 1: borrow $12,000 for 6 months at 9%', lines: [{ account: 'Cash', debit: 12000 * K }, { account: 'Notes Payable, Current', credit: 12000 * K }] },
    { t: 'entry', caption: 'Dec 31: accrue 2 months of interest ($12,000 × 9% × 2/12)', lines: [{ account: 'Interest Expense', debit: 180 * K }, { account: 'Interest Payable', credit: 180 * K }] },
    { t: 'entry', caption: 'May 1: repay principal and 6 months of interest', lines: [{ account: 'Notes Payable, Current', debit: 12000 * K }, { account: 'Interest Payable', debit: 180 * K }, { account: 'Interest Expense', debit: 360 * K }, { account: 'Cash', credit: 12540 * K }] },
    { t: 'callout', tone: 'tip', text: 'Sales tax is not revenue: when a customer pays $1,070 including 7% sales tax, Sales Revenue is $1,000 and Sales Tax Payable is $70.' },
  ],
};

const payrollLesson: Lesson = {
  id: 'm10.payroll',
  moduleId: 'm10',
  kind: 'concept',
  title: 'Payroll liabilities',
  minutes: 12,
  blocks: [
    { t: 'p', text: 'An employer **withholds** amounts from employees’ gross pay and owes them to the government: income taxes and the employee share of **FICA** (Social Security and Medicare). The employee receives **net pay**.' },
    { t: 'p', text: 'The employer also pays **payroll taxes** of its own: its matching share of FICA, and federal and state unemployment taxes. These are an additional expense of the business.' },
    { t: 'entry', caption: 'Payroll: gross $10,000; income tax withheld $1,200; FICA 7.65%', lines: [{ account: 'Salaries and Wages Expense', debit: 10000 * K }, { account: 'Payroll Taxes Payable (FICA)', credit: 765 * K }, { account: 'Income Tax Withholding Payable', credit: 1200 * K }, { account: 'Salaries and Wages Payable (net pay)', credit: 8035 * K }] },
    { t: 'entry', caption: 'Employer payroll taxes (FICA match $765, unemployment $600)', lines: [{ account: 'Payroll Tax Expense', debit: 1365 * K }, { account: 'Payroll Taxes Payable', credit: 1365 * K }] },
    { t: 'callout', tone: 'warn', title: 'Rates and wage bases change', text: 'Social Security and unemployment taxes stop once an employee’s earnings for the year pass a wage base. The rates in LedgerLab’s exercises are illustrative and stated in each problem; check current figures before using them in practice.' },
  ],
};

const bondsLesson: Lesson = {
  id: 'm10.bonds',
  moduleId: 'm10',
  kind: 'concept',
  title: 'Bonds payable',
  minutes: 15,
  blocks: [
    { t: 'p', text: 'A **bond** promises to pay its **face value** at maturity and interest at the **stated (contract) rate** on the face value each period. Investors pay a price that gives them the **market rate** at the time of issue.' },
    {
      t: 'table',
      head: ['Market rate vs stated rate', 'Issued at', 'Interest expense each period'],
      rows: [['Market = stated', 'Face value', 'Equals the cash interest'], ['Market > stated', 'A **discount** (below face)', 'More than the cash interest'], ['Market < stated', 'A **premium** (above face)', 'Less than the cash interest']],
    },
    { t: 'p', text: '**Price** = present value of the face value + present value of the interest payments, both at the market rate per period. (See Appendix A, time value of money.)' },
    { t: 'callout', tone: 'key', title: 'Effective-interest amortization', text: 'Interest expense = carrying value × market rate per period. The difference from the cash interest amortizes the discount (carrying value rises toward face) or the premium (carrying value falls toward face). Straight-line amortization spreads the discount or premium evenly; it is allowed only if the result is not materially different.' },
    { t: 'p', text: 'A discount is shown as a contra liability (Discount on Bonds Payable); a premium as an adjunct (Premium on Bonds Payable). **Carrying value** = face − unamortized discount, or face + unamortized premium. Retiring bonds early gives a gain or loss equal to carrying value − price paid.' },
  ],
};

const otherLesson: Lesson = {
  id: 'm10.other',
  moduleId: 'm10',
  kind: 'concept',
  title: 'Installment notes, leases, contingencies and warranties',
  minutes: 10,
  blocks: [
    { t: 'p', text: 'An **installment note** is repaid in equal payments. Each payment covers the interest on the balance for that period; the rest reduces principal. Mortgages and car loans work this way.' },
    { t: 'p', text: '**Leases.** Under current US GAAP (ASC 842), a lessee records a **right-of-use asset** and a **lease liability** (the present value of the lease payments) for leases longer than 12 months. Finance leases and operating leases differ in how expense is reported on the income statement.' },
    {
      t: 'table',
      head: ['Loss contingency (e.g. a lawsuit)', 'Amount can be estimated', 'Amount cannot be estimated'],
      rows: [['**Probable**', 'Accrue a liability and a loss', 'Disclose in the notes'], ['**Reasonably possible**', 'Disclose in the notes', 'Disclose in the notes'], ['**Remote**', 'Nothing', 'Nothing']],
    },
    { t: 'p', text: '**Warranties** are estimated in the period of the sale: debit Warranty Expense, credit Estimated Warranty Liability. Later repairs reduce the liability, not expense.' },
  ],
};

const workedLesson: Lesson = {
  id: 'm10.worked',
  moduleId: 'm10',
  kind: 'worked_example',
  title: 'Worked example: bonds issued at a discount',
  minutes: 11,
  blocks: [
    { t: 'p', text: 'Westfield Robotics issues **$100,000** of 5-year, **8%** bonds paying interest **semiannually**, when the market rate is **10%**.' },
    {
      t: 'steps',
      steps: [
        { title: 'Rates and periods', body: [{ t: 'p', text: '10 semiannual periods. Cash interest = $100,000 × 8% ÷ 2 = $4,000. Market rate per period = 5%.' }] },
        { title: 'Price', body: [{ t: 'p', text: 'PV of face: $100,000 × 0.61391 = $61,391.33. PV of interest: $4,000 × 7.72173 = $30,886.94. **Price $92,278.27**, a discount of $7,721.73.' }, { t: 'entry', lines: [{ account: 'Cash', debit: 9227827 }, { account: 'Discount on Bonds Payable', debit: 772173 }, { account: 'Bonds Payable', credit: 100000 * K }] }] },
        { title: 'First interest payment', body: [{ t: 'p', text: 'Interest expense = $92,278.27 × 5% = $4,613.91. Discount amortized = $4,613.91 − $4,000 = $613.91. Carrying value becomes $92,892.18.' }, { t: 'entry', lines: [{ account: 'Interest Expense', debit: 461391 }, { account: 'Discount on Bonds Payable', credit: 61391 }, { account: 'Cash', credit: 4000 * K }] }] },
        { title: 'Over the life', body: [{ t: 'p', text: 'Each period the carrying value rises, so interest expense rises. After 10 periods the discount is fully amortized and the carrying value is $100,000. Total interest expense = $40,000 cash + $7,721.73 discount = $47,721.73.' }] },
      ],
    },
  ],
};

// ── Generators ─────────────────────────────────────────────────────

function bondTerms(r: Rng): BondTerms {
  const statedBp = r.pick([500, 600, 700, 800, 900]);
  let marketBp = statedBp + r.pick([-200, -100, 100, 200]);
  if (marketBp <= 0) marketBp = statedBp + 100;
  return { face: r.pick([100000, 200000, 250000, 500000]) * K, statedBp, marketBp, years: r.pick([3, 4, 5, 10]), paymentsPerYear: 2 };
}

const bondIntro = (t: BondTerms, firm: string) => `${firm} issues ${$(t.face)} of ${t.years}-year, ${t.statedBp / 100}% bonds on January 1, paying interest semiannually on June 30 and December 31. The market rate for similar bonds is ${t.marketBp / 100}%.`;

const CONTINGENCY_PLACES = [
  { id: 'accrue', label: 'Accrue a liability' },
  { id: 'disclose', label: 'Disclose in the notes only' },
  { id: 'none', label: 'No accrual or disclosure' },
];
const CONTINGENCY_ITEMS: ClassifyItem[] = [
  { id: 'k1', text: 'A lawsuit the company will probably lose; lawyers estimate damages of $250,000.', correct: 'accrue', explain: 'Probable and estimable.' },
  { id: 'k2', text: 'A lawsuit the company will probably lose; the amount cannot be estimated.', correct: 'disclose', explain: 'Probable but not estimable: disclose.' },
  { id: 'k3', text: 'A claim that is reasonably possible but not probable; estimated at $40,000.', correct: 'disclose', explain: 'Reasonably possible: disclose, do not accrue.' },
  { id: 'k4', text: 'A nuisance claim lawyers consider remote.', correct: 'none', explain: 'Remote contingencies need not be disclosed.' },
  { id: 'k5', text: 'Products sold this year carry a 2-year warranty; past experience gives a reliable estimate of repair costs.', correct: 'accrue', explain: 'Warranty costs are probable and estimable: accrue in the year of sale.' },
  { id: 'k6', text: 'The company guaranteed a supplier’s bank loan; default is reasonably possible.', correct: 'disclose', explain: 'Reasonably possible: disclose.' },
];

// ── Exercises ──────────────────────────────────────────────────────

export const M10_LESSONS: Lesson[] = [currentLesson, payrollLesson, bondsLesson, otherLesson, workedLesson];

export const M10_EXERCISES: Exercise[] = [
  {
    id: 'm10.note-payable',
    moduleId: 'm10',
    stage: 'guided',
    title: 'A note payable across year end',
    summary: 'Borrow, accrue interest, repay.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const principal = r.money(5000, 60000, 1000);
      const bp = r.pick([600, 750, 800, 900, 1200]);
      const startMonth = r.pick([9, 10, 11]);
      const months = r.pick([6, 9, 12]);
      const accruedMonths = 12 - startMonth + 1;
      const accrued = Math.round((principal * bp * accruedMonths) / 10000 / 12);
      const total = Math.round((principal * bp * months) / 10000 / 12);
      const mStr = String(startMonth).padStart(2, '0');
      const dueMonth = ((startMonth + months - 1) % 12) + 1;
      const dueYear = 2026 + Math.floor((startMonth + months - 1) / 12);
      const tasks: JournalTask[] = [
        { id: 'n1', date: `2026-${mStr}-01`, prompt: `Borrow ${$(principal)} from the bank, signing a ${months}-month, ${bp / 100}% note.`, key: { lines: [dr('cash', principal), cr('notes_payable_current', principal, 'A note due within a year is a current liability.')] } },
        { id: 'n2', date: '2026-12-31', prompt: `Accrue interest for ${accruedMonths} months at year end.`, key: { lines: [dr('interest_expense', accrued, `${$(principal)} × ${bp / 100}% × ${accruedMonths}/12.`), cr('interest_payable', accrued, 'Interest owed but not yet paid.')] } },
        { id: 'n3', date: `${dueYear}-${String(dueMonth).padStart(2, '0')}-01`, prompt: 'Repay the note with all interest at maturity.', key: { lines: [dr('notes_payable_current', principal), dr('interest_payable', accrued, 'Settle the interest accrued last year.'), dr('interest_expense', total - accrued, 'Interest for the months of this year.'), cr('cash', principal + total)] } },
      ];
      return { intro: [{ t: 'p', text: `${r.pick(FIRMS)} has a December 31 year end.` }], spec: { kind: 'journal', chartTemplate: 'service', entries: tasks }, hints: ['Interest = principal × rate × months ÷ 12.', 'At maturity, part of the interest was already recorded as Interest Payable.'] };
    },
  },
  {
    id: 'm10.payroll-calc',
    moduleId: 'm10',
    stage: 'guided',
    title: 'Compute a payroll',
    summary: 'Withholdings, net pay and employer taxes.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const gross = r.money(1500, 6000, 10);
      const ytdBefore = r.pick([0, 0, r.money(3000, 6900, 100), r.money(7000, 40000, 100)]);
      const tax = Math.round(gross * r.int(8, 18) / 100 / 100) * 100;
      const p = payroll({ gross, ytdBefore, incomeTaxWithheld: tax, rates: RATES });
      const fullFuta = Math.round((gross * RATES.futaBp) / 10000);
      return {
        intro: [{ t: 'p', text: `An employee earns ${$(gross)} this pay period; earlier this year they earned ${$(ytdBefore)}. Income tax withheld: ${$(tax)}. Rates: ${RATE_TEXT}` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'fica', label: 'Employee FICA withheld (Social Security + Medicare)', answer: p.employee.socialSecurity + p.employee.medicare },
            { id: 'net', label: 'Net pay', answer: p.netPay, mistakes: [{ value: gross - tax, message: 'Also deduct the employee’s FICA.' }] },
            { id: 'futa', label: 'Employer federal unemployment tax', answer: p.employer.futa, mistakes: fullFuta !== p.employer.futa ? [{ value: fullFuta, message: 'Unemployment tax applies only to the first $7,000 of the year’s earnings.' }] : [] },
            { id: 'emp', label: 'Total employer payroll taxes', answer: p.employer.total },
          ],
        },
        hints: ['FICA = 6.2% + 1.45% of gross (Social Security only up to its wage base).', 'Net pay = gross − all deductions.', 'Unemployment taxes apply to the part of this pay that falls within the first $7,000 of the year.', 'Employer taxes = matching FICA + federal and state unemployment.'],
      };
    },
  },
  {
    id: 'm10.payroll-entry',
    moduleId: 'm10',
    stage: 'guided',
    title: 'Record a payroll',
    summary: 'The payroll entry and the employer’s taxes.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const gross = r.money(8000, 40000, 100);
      const tax = Math.round(gross * r.int(10, 16) / 100 / 100) * 100;
      const p = payroll({ gross, incomeTaxWithheld: tax, rates: RATES });
      const fica = p.employee.socialSecurity + p.employee.medicare;
      const tasks: JournalTask[] = [
        { id: 'p1', date: '2026-03-31', prompt: `Record the March payroll: gross pay ${$(gross)}, income tax withheld ${$(tax)}, employee FICA ${$(fica)}. Net pay will be paid on April 2.`, key: { lines: [dr('wages_expense', gross, 'The expense is the full gross pay.'), cr('payroll_taxes_payable', fica, 'Employee FICA withheld, owed to the government.'), cr('withholding_payable', tax), cr('wages_payable', p.netPay, 'Net pay owed to employees.')] } },
        { id: 'p2', date: '2026-03-31', prompt: `Record the employer’s payroll taxes: FICA ${$(fica)}, federal unemployment ${$(p.employer.futa)}, state unemployment ${$(p.employer.suta)}.`, key: { lines: [dr('payroll_tax_expense', p.employer.total, 'Employer taxes are an extra cost of employing people.'), cr('payroll_taxes_payable', p.employer.total)] } },
      ];
      return { intro: [{ t: 'p', text: 'All employees are below every wage base.' }], spec: { kind: 'journal', chartTemplate: 'service', entries: tasks }, hints: ['Debit Salaries and Wages Expense for gross pay; credit a liability for each withholding and for net pay.', 'Employer taxes go to Payroll Tax Expense.'] };
    },
  },
  {
    id: 'm10.bond-price',
    moduleId: 'm10',
    stage: 'guided',
    title: 'Price a bond issue',
    summary: 'Discount or premium, and the first period’s interest.',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const t = bondTerms(r);
      const p = bondPrice(t);
      const s = bondSchedule(t);
      return {
        intro: [{ t: 'p', text: `${bondIntro(t, r.pick(FIRMS))} Use the effective-interest method. Answers within $2 are accepted (table factors are rounded).` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'price', label: 'Issue price', answer: p.price, tolerance: 200, mistakes: [{ value: t.face, message: 'The rates differ, so the bonds are not issued at face value.' }] },
            { id: 'cash', label: 'Cash interest each period', answer: p.cashInterest, mistakes: [{ value: (t.face * t.statedBp) / 10000, message: 'Interest is paid twice a year: halve the annual amount.' }] },
            { id: 'exp', label: 'Interest expense for the first period', answer: s[0]!.interestExpense, tolerance: 200, mistakes: [{ value: p.cashInterest, message: 'Interest expense uses the market rate on the carrying value.' }] },
            { id: 'cv', label: 'Carrying value after the first payment', answer: s[0]!.carrying, tolerance: 200 },
          ],
        },
        hints: [`There are ${t.years * 2} semiannual periods; the market rate per period is ${t.marketBp / 200}%.`, 'Price = face × PV factor + interest payment × PV annuity factor.', 'Interest expense = carrying value × market rate per period.'],
      };
    },
  },
  {
    id: 'm10.bond-entries',
    moduleId: 'm10',
    stage: 'guided',
    title: 'Journalize bonds',
    summary: 'Issue, first interest payment (effective interest).',
    version: 1,
    build(seed) {
      const r = rng(seed);
      const t = bondTerms(r);
      const p = bondPrice(t);
      const s = bondSchedule(t);
      const disc = p.discount > 0;
      const amort = Math.abs(s[0]!.amortization);
      const tasks: JournalTask[] = [
        {
          id: 'b1',
          date: '2026-01-01',
          prompt: `Issue the bonds for ${$(p.price)}.`,
          key: { lines: disc ? [dr('cash', p.price), dr('discount_on_bonds', p.discount, 'The bonds sold below face value.'), cr('bonds_payable', t.face, 'Bonds Payable is always recorded at face value.')] : [dr('cash', p.price), cr('bonds_payable', t.face, 'Bonds Payable is always recorded at face value.'), cr('premium_on_bonds', p.premium, 'The bonds sold above face value.')] },
        },
        {
          id: 'b2',
          date: '2026-06-30',
          prompt: `Pay the first interest of ${$(p.cashInterest)}; interest expense is ${$(s[0]!.interestExpense)}.`,
          key: { lines: disc ? [dr('interest_expense', s[0]!.interestExpense), cr('discount_on_bonds', amort, 'Part of the discount becomes interest expense.'), cr('cash', p.cashInterest)] : [dr('interest_expense', s[0]!.interestExpense), dr('premium_on_bonds', amort, 'Part of the premium reduces interest expense.'), cr('cash', p.cashInterest)] },
        },
      ];
      return { intro: [{ t: 'p', text: bondIntro(t, r.pick(FIRMS)) }], spec: { kind: 'journal', chartTemplate: 'corporation', entries: tasks }, hints: ['Record Bonds Payable at face; the difference from the price is a discount (debit) or premium (credit).', 'Interest expense − cash interest = the amount of discount (or premium) amortized.'] };
    },
  },
  {
    id: 'm10.contingencies',
    moduleId: 'm10',
    stage: 'guided',
    title: 'Contingencies and warranties',
    summary: 'Accrue, disclose, or neither?',
    version: 1,
    build(seed) {
      return { intro: [{ t: 'p', text: 'How should each item be reported at year end?' }], spec: { kind: 'classify', categories: CONTINGENCY_PLACES, items: rng(seed).sample(CONTINGENCY_ITEMS, 5) }, hints: ['Accrue only when a loss is probable and can be reasonably estimated.', 'Reasonably possible losses are disclosed; remote ones are ignored.'] };
    },
  },
  {
    id: 'm10.case.bonds',
    moduleId: 'm10',
    stage: 'case',
    title: 'Case: a bond amortization schedule',
    summary: 'Carrying values, total interest and early retirement.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x9b05688c);
      const t = bondTerms(r);
      const p = bondPrice(t);
      const s = bondSchedule(t);
      const k = r.int(2, Math.min(5, s.length - 1));
      const retirePct = r.pick([97, 98, 101, 102, 103]);
      const paid = (t.face * retirePct) / 100;
      const total = s.reduce((x, row) => x + row.interestExpense, 0);
      return {
        intro: [{ t: 'p', text: `${bondIntro(t, r.pick(FIRMS))} The bonds sell for ${$(p.price)}; use the effective-interest method.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'cv', label: `Carrying value after payment ${k}`, answer: s[k - 1]!.carrying, tolerance: 2 },
            { id: 'ie', label: `Interest expense for period ${k}`, answer: s[k - 1]!.interestExpense, tolerance: 2 },
            { id: 'tot', label: 'Total interest expense over the life of the bonds', answer: total, tolerance: 2 },
            { id: 'ret', label: `Gain (+) or loss (−) if all the bonds are retired at ${retirePct} right after payment ${k}`, answer: bondRetirement(s[k - 1]!.carrying, paid), tolerance: 2 },
          ],
        },
        hints: [],
      };
    },
  },
  {
    id: 'm10.case.installment',
    moduleId: 'm10',
    stage: 'case',
    title: 'Case: an installment note',
    summary: 'Payment, interest and balance.',
    version: 1,
    build(seed) {
      const r = rng(seed ^ 0x5be0cd19);
      const principal = r.money(10000, 60000, 1000);
      const bp = r.pick([600, 700, 800, 900]);
      const years = r.pick([2, 3, 4, 5]);
      const s = installmentSchedule(principal, bp, years, 12);
      return {
        intro: [{ t: 'p', text: `${r.pick(FIRMS)} buys a vehicle with a ${$(principal)}, ${years}-year installment note at ${bp / 100}% a year, paid monthly. Answers within $1 are accepted.` }],
        spec: {
          kind: 'numeric',
          questions: [
            { id: 'pay', label: 'Monthly payment', answer: s[0]!.payment, tolerance: 100 },
            { id: 'i1', label: 'Interest in the first payment', answer: s[0]!.interest, tolerance: 100 },
            { id: 'b2', label: 'Balance after the second payment', answer: s[1]!.balance, tolerance: 100 },
          ],
        },
        hints: [],
      };
    },
  },
];
