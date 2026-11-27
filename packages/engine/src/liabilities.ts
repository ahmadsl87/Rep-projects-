/**
 * Liabilities (Module 10): bond pricing and amortization schedules,
 * installment notes, and payroll. Each schedule ends exactly at its target
 * (face value or zero); the last period takes any rounding.
 */
import { divRound, type Minor } from './money';
import { annuityPayment, presentValue, presentValueOfAnnuity } from './tvm';

export class LiabilityError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'LiabilityError';
  }
}

export interface BondTerms {
  face: Minor;
  /** Annual stated (coupon) rate in basis points (800 = 8%). */
  statedBp: number;
  /** Annual market (effective) rate at issue, in basis points. */
  marketBp: number;
  years: number;
  /** Interest payments a year (2 = semiannual). */
  paymentsPerYear: number;
}

function checkBond(t: BondTerms): void {
  if (!Number.isSafeInteger(t.face) || t.face <= 0) throw new LiabilityError('Face value must be positive.');
  if (!Number.isInteger(t.years) || t.years <= 0 || t.years > 50) throw new LiabilityError('Term must be 1 to 50 years.');
  if (![1, 2, 4, 12].includes(t.paymentsPerYear)) throw new LiabilityError('Payments per year must be 1, 2, 4 or 12.');
  if (t.statedBp < 0 || t.marketBp <= 0) throw new LiabilityError('Rates must be positive.');
}

/** Issue price = PV of face + PV of the interest annuity, at the market rate per period. */
export function bondPrice(t: BondTerms): { price: Minor; cashInterest: Minor; periods: number; discount: Minor; premium: Minor } {
  checkBond(t);
  const periods = t.years * t.paymentsPerYear;
  const i = t.marketBp / 10000 / t.paymentsPerYear;
  const cashInterest = divRound(t.face * t.statedBp, 10000 * t.paymentsPerYear);
  const price = presentValue(t.face, i, periods) + presentValueOfAnnuity(cashInterest, i, periods);
  return { price, cashInterest, periods, discount: Math.max(0, t.face - price), premium: Math.max(0, price - t.face) };
}

export interface BondRow {
  period: number;
  cashInterest: Minor;
  interestExpense: Minor;
  /** Positive: discount amortized (carrying value rises). Negative: premium amortized. */
  amortization: Minor;
  carrying: Minor;
}

/**
 * Amortization schedule. Effective-interest: expense = carrying value × market
 * rate per period. Straight-line: the discount or premium is spread evenly.
 */
export function bondSchedule(t: BondTerms, method: 'effective' | 'straight_line' = 'effective', issuePrice?: Minor): BondRow[] {
  const p = bondPrice(t);
  const price = issuePrice ?? p.price;
  const i = t.marketBp / 10000 / t.paymentsPerYear;
  const rows: BondRow[] = [];
  let carrying = price;
  for (let n = 1; n <= p.periods; n++) {
    let expense: Minor;
    if (n === p.periods) expense = t.face - carrying + p.cashInterest;
    else if (method === 'effective') expense = Math.round(carrying * i);
    else expense = p.cashInterest + divRound(t.face - price, p.periods);
    const amortization = expense - p.cashInterest;
    carrying += amortization;
    rows.push({ period: n, cashInterest: p.cashInterest, interestExpense: expense, amortization, carrying });
  }
  return rows;
}

/** Retiring bonds before maturity: gain (+) or loss (−) = carrying value − price paid. */
export function bondRetirement(carrying: Minor, pricePaid: Minor): Minor {
  return carrying - pricePaid;
}

export interface InstallmentRow {
  period: number;
  payment: Minor;
  interest: Minor;
  principal: Minor;
  balance: Minor;
}

/** Installment note with equal payments; `annualBp` with `paymentsPerYear` payments a year. */
export function installmentSchedule(principal: Minor, annualBp: number, years: number, paymentsPerYear = 12): InstallmentRow[] {
  const n = years * paymentsPerYear;
  const i = annualBp / 10000 / paymentsPerYear;
  const payment = annuityPayment(principal, i, n);
  const rows: InstallmentRow[] = [];
  let balance = principal;
  for (let k = 1; k <= n; k++) {
    const interest = Math.round(balance * i);
    const pay = k === n ? balance + interest : payment;
    const toPrincipal = pay - interest;
    balance -= toPrincipal;
    rows.push({ period: k, payment: pay, interest, principal: toPrincipal, balance });
  }
  return rows;
}

export interface PayrollRates {
  /** Social Security (OASDI) rate in basis points and its annual wage base. */
  socialSecurityBp: number;
  socialSecurityBase: Minor;
  medicareBp: number;
  futaBp: number;
  futaBase: Minor;
  sutaBp: number;
  sutaBase: Minor;
}

/**
 * Illustrative rates for exercises (Social Security 6.2%, Medicare 1.45%,
 * FUTA 0.6% net of the state credit on the first $7,000, state unemployment
 * 5.4% on the first $7,000). Wage bases and state rates change every year;
 * the Social Security base here is an illustrative round number, not a
 * specific year's figure. Exercises state the rates they use.
 */
export const ILLUSTRATIVE_PAYROLL_RATES: PayrollRates = {
  socialSecurityBp: 620,
  socialSecurityBase: 170_000_00,
  medicareBp: 145,
  futaBp: 60,
  futaBase: 7_000_00,
  sutaBp: 540,
  sutaBase: 7_000_00,
};

export interface PayrollResult {
  gross: Minor;
  employee: { socialSecurity: Minor; medicare: Minor; incomeTax: Minor; other: Minor; total: Minor };
  netPay: Minor;
  employer: { socialSecurity: Minor; medicare: Minor; futa: Minor; suta: Minor; total: Minor };
}

/** One employee's pay for one period. `ytdBefore` = gross earnings earlier in the year (for wage bases). */
export function payroll(p: { gross: Minor; ytdBefore?: Minor; incomeTaxWithheld: Minor; otherDeductions?: Minor; rates?: PayrollRates }): PayrollResult {
  const r = p.rates ?? ILLUSTRATIVE_PAYROLL_RATES;
  const ytd = p.ytdBefore ?? 0;
  if (p.gross < 0 || ytd < 0 || p.incomeTaxWithheld < 0) throw new LiabilityError('Amounts cannot be negative.');
  const under = (base: Minor) => Math.max(0, Math.min(p.gross, base - ytd));
  const pct = (amount: Minor, bp: number) => divRound(amount * bp, 10000);
  const ss = pct(under(r.socialSecurityBase), r.socialSecurityBp);
  const med = pct(p.gross, r.medicareBp);
  const other = p.otherDeductions ?? 0;
  const empTotal = ss + med + p.incomeTaxWithheld + other;
  if (empTotal > p.gross) throw new LiabilityError('Deductions are more than gross pay.');
  const futa = pct(under(r.futaBase), r.futaBp);
  const suta = pct(under(r.sutaBase), r.sutaBp);
  return {
    gross: p.gross,
    employee: { socialSecurity: ss, medicare: med, incomeTax: p.incomeTaxWithheld, other, total: empTotal },
    netPay: p.gross - empTotal,
    employer: { socialSecurity: ss, medicare: med, futa, suta, total: ss + med + futa + suta },
  };
}
