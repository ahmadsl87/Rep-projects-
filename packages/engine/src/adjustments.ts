/**
 * Adjusting-entry calculators (Module 4).
 *
 * Each returns the amount, the formula with the numbers filled in, and a
 * plain-language explanation. All arithmetic is exact integer math in minor
 * units; where a division does not come out even it is rounded half-up.
 * Interest rates are given in basis points (6% = 600) to stay exact.
 */
import { divRound, formatMoney, type Minor } from './money';

export type AdjustmentKind =
  | 'prepaid_expired'
  | 'supplies_used'
  | 'unearned_earned'
  | 'accrued_revenue'
  | 'accrued_expense'
  | 'accrued_interest'
  | 'depreciation';

export interface AdjustmentCalc {
  amount: Minor;
  /** e.g. "$2,400.00 × 1 ÷ 12 months = $200.00" */
  formula: string;
  explanation: string;
}

export class AdjustmentError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'AdjustmentError';
  }
}

const $ = (m: Minor) => formatMoney(m);
const positiveInt = (n: number, label: string) => {
  if (!Number.isSafeInteger(n) || n <= 0) throw new AdjustmentError(`${label} must be a positive whole number.`);
};
const nonNegative = (n: number, label: string) => {
  if (!Number.isSafeInteger(n) || n < 0) throw new AdjustmentError(`${label} cannot be negative.`);
};

/** Deferred expense: the part of a prepayment used up so far. */
export function prepaidExpired(p: { cost: Minor; totalMonths: number; monthsUsed: number }): AdjustmentCalc {
  nonNegative(p.cost, 'The amount prepaid');
  positiveInt(p.totalMonths, 'The coverage period');
  nonNegative(p.monthsUsed, 'Months used');
  if (p.monthsUsed > p.totalMonths) throw new AdjustmentError('Months used cannot exceed the coverage period.');
  const amount = divRound(p.cost * p.monthsUsed, p.totalMonths);
  return {
    amount,
    formula: `${$(p.cost)} × ${p.monthsUsed} ÷ ${p.totalMonths} months = ${$(amount)}`,
    explanation: `${p.monthsUsed} of ${p.totalMonths} months have passed, so that share of the prepayment is now an expense. The rest stays an asset.`,
  };
}

/** Supplies: balance in the account minus the count of supplies still on hand. */
export function suppliesUsed(p: { balance: Minor; onHand: Minor }): AdjustmentCalc {
  nonNegative(p.balance, 'The Supplies balance');
  nonNegative(p.onHand, 'Supplies on hand');
  if (p.onHand > p.balance) throw new AdjustmentError('Supplies on hand cannot be more than the Supplies balance. Check the count or look for an unrecorded purchase.');
  const amount = p.balance - p.onHand;
  return {
    amount,
    formula: `${$(p.balance)} available − ${$(p.onHand)} on hand = ${$(amount)} used`,
    explanation: 'Supplies used during the period become an expense; the supplies still on hand remain an asset.',
  };
}

/** Deferred revenue: the part of an advance payment now earned. */
export function unearnedEarned(p: { received: Minor; totalUnits: number; unitsDelivered: number }): AdjustmentCalc {
  nonNegative(p.received, 'The advance payment');
  positiveInt(p.totalUnits, 'The total number of months or jobs');
  nonNegative(p.unitsDelivered, 'Months or jobs delivered');
  if (p.unitsDelivered > p.totalUnits) throw new AdjustmentError('Delivered cannot exceed the total paid for.');
  const amount = divRound(p.received * p.unitsDelivered, p.totalUnits);
  return {
    amount,
    formula: `${$(p.received)} × ${p.unitsDelivered} ÷ ${p.totalUnits} = ${$(amount)}`,
    explanation: 'The service delivered so far is now earned revenue; the liability to the customer goes down by the same amount.',
  };
}

/** Accrued revenue: work performed but not yet billed or recorded. */
export function accruedRevenue(p: { amount: Minor }): AdjustmentCalc {
  positiveInt(p.amount, 'The amount earned');
  return {
    amount: p.amount,
    formula: `${$(p.amount)} earned, not yet recorded`,
    explanation: 'The work is done, so the revenue belongs to this period even though no invoice or cash has been recorded yet. A receivable records the customer’s debt.',
  };
}

/** Accrued expense, e.g. wages earned by employees since the last payday. */
export function accruedExpense(p: { dailyRate: Minor; days: number }): AdjustmentCalc {
  positiveInt(p.dailyRate, 'The daily amount');
  positiveInt(p.days, 'The number of days');
  const amount = p.dailyRate * p.days;
  return {
    amount,
    formula: `${$(p.dailyRate)} per day × ${p.days} days = ${$(amount)}`,
    explanation: 'The cost was incurred this period (the work was done) but not yet paid, so record the expense and a liability.',
  };
}

/** Accrued interest: principal × annual rate × time (in months of 12, or days of 360). */
export function accruedInterest(p: { principal: Minor; annualRateBp: number; months?: number; days?: number }): AdjustmentCalc {
  positiveInt(p.principal, 'The principal');
  positiveInt(p.annualRateBp, 'The interest rate');
  if ((p.months === undefined) === (p.days === undefined)) throw new AdjustmentError('Give the time in months or in days (one of them).');
  const pct = `${p.annualRateBp / 100}%`;
  if (p.months !== undefined) {
    positiveInt(p.months, 'The number of months');
    const amount = divRound(p.principal * p.annualRateBp * p.months, 10000 * 12);
    return {
      amount,
      formula: `${$(p.principal)} × ${pct} × ${p.months}/12 = ${$(amount)}`,
      explanation: 'Interest builds up with time. The portion for this period is an expense and is owed (payable) until it is paid.',
    };
  }
  const days = p.days as number;
  positiveInt(days, 'The number of days');
  const amount = divRound(p.principal * p.annualRateBp * days, 10000 * 360);
  return {
    amount,
    formula: `${$(p.principal)} × ${pct} × ${days}/360 = ${$(amount)}`,
    explanation: 'Interest builds up day by day (here on a 360-day year). The portion for this period is an expense and a liability until paid.',
  };
}

/** Straight-line depreciation for part of the useful life. */
export function straightLineDepreciation(p: { cost: Minor; salvage: Minor; lifeMonths: number; months: number }): AdjustmentCalc {
  positiveInt(p.cost, 'The cost');
  nonNegative(p.salvage, 'The salvage value');
  positiveInt(p.lifeMonths, 'The useful life');
  positiveInt(p.months, 'The number of months');
  if (p.salvage >= p.cost) throw new AdjustmentError('Salvage value must be less than cost.');
  const amount = divRound((p.cost - p.salvage) * p.months, p.lifeMonths);
  return {
    amount,
    formula: `(${$(p.cost)} − ${$(p.salvage)}) × ${p.months} ÷ ${p.lifeMonths} months = ${$(amount)}`,
    explanation: 'Depreciation spreads the cost of the asset (less what it will be worth at the end) over the periods that use it. It is credited to Accumulated Depreciation, a contra asset, so the original cost stays visible.',
  };
}
