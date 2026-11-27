/**
 * Time value of money (Appendix A). Rates are per period as decimals (0.05 =
 * 5% per period). Results in minor units are rounded to the nearest unit;
 * factors are shown to 5 decimals in lessons, but calculations use full
 * precision, so answers can differ by a few cents from table-based ones.
 */
import type { Minor } from './money';

export class TvmError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'TvmError';
  }
}

function check(rate: number, periods: number): void {
  if (!(rate >= 0 && rate < 1)) throw new TvmError('The rate per period must be between 0 and 1 (e.g. 0.05 for 5%).');
  if (!Number.isInteger(periods) || periods < 0 || periods > 1200) throw new TvmError('The number of periods must be a whole number from 0 to 1,200.');
}

export const fvFactor = (rate: number, periods: number): number => (check(rate, periods), (1 + rate) ** periods);
export const pvFactor = (rate: number, periods: number): number => (check(rate, periods), (1 + rate) ** -periods);
/** Present value of an ordinary annuity of 1 (payments at the end of each period). */
export const pvAnnuityFactor = (rate: number, periods: number): number => (check(rate, periods), rate === 0 ? periods : (1 - (1 + rate) ** -periods) / rate);
/** Future value of an ordinary annuity of 1. */
export const fvAnnuityFactor = (rate: number, periods: number): number => (check(rate, periods), rate === 0 ? periods : ((1 + rate) ** periods - 1) / rate);

export const futureValue = (amount: Minor, rate: number, periods: number): Minor => Math.round(amount * fvFactor(rate, periods));
export const presentValue = (amount: Minor, rate: number, periods: number): Minor => Math.round(amount * pvFactor(rate, periods));
export const presentValueOfAnnuity = (payment: Minor, rate: number, periods: number): Minor => Math.round(payment * pvAnnuityFactor(rate, periods));
export const futureValueOfAnnuity = (payment: Minor, rate: number, periods: number): Minor => Math.round(payment * fvAnnuityFactor(rate, periods));
/** The level payment that repays `principal` over `periods` (an installment note or loan). */
export const annuityPayment = (principal: Minor, rate: number, periods: number): Minor => {
  if (periods === 0) throw new TvmError('At least one payment is needed.');
  return Math.round(principal / pvAnnuityFactor(rate, periods));
};
