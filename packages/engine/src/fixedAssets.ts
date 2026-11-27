/**
 * Plant and intangible assets (Module 9): depreciation schedules, partial
 * years, disposals, impairment and revisions of estimates. Amounts are minor
 * units; every schedule ends exactly at salvage value (the last period takes
 * any rounding).
 *
 * Partial years use whole months with a mid-month convention: an asset placed
 * in service on or before the 15th is depreciated from that month; after the
 * 15th, from the next month. (Textbooks differ; this rule is stated in the
 * lessons and on the Fixed Assets page.)
 */
import { addMonths, endOfMonth, type IsoDate } from './dates';
import { divRound, type Minor } from './money';

export type DepreciationMethod = 'straight_line' | 'declining_balance' | 'units_of_output';

export interface AssetSpec {
  cost: Minor;
  salvage: Minor;
  lifeYears: number;
  method: DepreciationMethod;
  /** Declining balance: 2 = double-declining, 1.5 = 150%. */
  factor?: number;
  /** Units of output: estimated total units over the life. */
  totalUnits?: number;
  inService: IsoDate;
}

export interface ScheduleRow {
  /** Last day of the fiscal year (or of the asset's life, if earlier). */
  periodEnd: IsoDate;
  months: number;
  units?: number;
  depreciation: Minor;
  accumulated: Minor;
  bookValue: Minor;
}

export class FixedAssetError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'FixedAssetError';
  }
}

function check(spec: AssetSpec): void {
  if (!Number.isSafeInteger(spec.cost) || spec.cost <= 0) throw new FixedAssetError('Cost must be a positive amount.');
  if (!Number.isSafeInteger(spec.salvage) || spec.salvage < 0 || spec.salvage >= spec.cost) throw new FixedAssetError('Salvage value must be at least zero and less than cost.');
  if (!Number.isInteger(spec.lifeYears) || spec.lifeYears <= 0 || spec.lifeYears > 100) throw new FixedAssetError('Useful life must be a whole number of years (1 to 100).');
  if (spec.method === 'declining_balance' && !(spec.factor && spec.factor > 0 && spec.factor <= 3)) throw new FixedAssetError('Declining balance needs a factor such as 2 (double-declining) or 1.5.');
  if (spec.method === 'units_of_output' && !(spec.totalUnits && Number.isSafeInteger(spec.totalUnits) && spec.totalUnits > 0)) throw new FixedAssetError('Units of output needs the estimated total units.');
}

/** First day of the first month of depreciation (mid-month convention). */
export function depreciationStart(inService: IsoDate): IsoDate {
  const first = `${inService.slice(0, 7)}-01`;
  return Number(inService.slice(8, 10)) <= 15 ? first : addMonths(first, 1);
}

const monthIndex = (d: IsoDate) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7)) - 1;
const fromIndex = (i: number): IsoDate => endOfMonth(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}-01`);

/**
 * The depreciation schedule by fiscal year. `fiscalYearEndMonth` is 1–12
 * (default 12, December). Units of output needs `unitsByYear` (one entry per
 * fiscal year, starting with the first).
 */
export function depreciationSchedule(spec: AssetSpec, options: { fiscalYearEndMonth?: number; unitsByYear?: readonly number[] } = {}): ScheduleRow[] {
  check(spec);
  const fyEnd = options.fiscalYearEndMonth ?? 12;
  const start = monthIndex(depreciationStart(spec.inService));
  const lifeMonths = spec.lifeYears * 12;
  const end = start + lifeMonths - 1; // last month of the life
  const base = spec.cost - spec.salvage;
  const rows: ScheduleRow[] = [];
  let accumulated = 0;
  let m = start;
  let year = 0;
  while (m <= end) {
    // Months up to and including the next fiscal year end.
    const monthOfYear = (m % 12) + 1;
    const toFyEnd = (fyEnd - monthOfYear + 12) % 12;
    const last = Math.min(m + toFyEnd, end);
    const months = last - m + 1;
    const bookValue = spec.cost - accumulated;
    let dep: Minor;
    let units: number | undefined;
    if (spec.method === 'straight_line') {
      dep = last === end ? base - accumulated : divRound(base * (last - start + 1), lifeMonths) - accumulated;
    } else if (spec.method === 'declining_balance') {
      dep = last === end ? bookValue - spec.salvage : divRound(bookValue * (spec.factor as number) * months, spec.lifeYears * 12);
    } else {
      units = options.unitsByYear?.[year] ?? 0;
      if (!Number.isSafeInteger(units) || units < 0) throw new FixedAssetError('Units produced must be whole numbers, zero or more.');
      dep = divRound(base * units, spec.totalUnits as number);
    }
    dep = Math.max(0, Math.min(dep, bookValue - spec.salvage));
    accumulated += dep;
    rows.push({ periodEnd: fromIndex(last), months, ...(units !== undefined && { units }), depreciation: dep, accumulated, bookValue: spec.cost - accumulated });
    m = last + 1;
    year++;
  }
  return rows;
}

/**
 * Accumulated depreciation from the start of service through `date`
 * (straight-line and declining balance), prorating the current fiscal year
 * by whole months. Used to post depreciation for any period.
 */
export function accumulatedThrough(spec: AssetSpec, date: IsoDate, options: { fiscalYearEndMonth?: number } = {}): Minor {
  if (spec.method === 'units_of_output') throw new FixedAssetError('Units-of-output depreciation depends on units produced; record it from the units for the period.');
  const rows = depreciationSchedule(spec, options);
  const upTo = monthIndex(date) - (date === endOfMonth(date) ? 0 : 1); // only completed months count
  let total = 0;
  for (const r of rows) {
    const rowEnd = monthIndex(r.periodEnd);
    const rowStart = rowEnd - r.months + 1;
    if (upTo >= rowEnd) total += r.depreciation;
    else if (upTo >= rowStart) total += divRound(r.depreciation * (upTo - rowStart + 1), r.months);
  }
  return total;
}

/** Sale or retirement: book value and the gain (+) or loss (−). Depreciation must first be brought up to date. */
export function disposal(p: { cost: Minor; accumulated: Minor; proceeds: Minor }): { bookValue: Minor; gainLoss: Minor } {
  if (p.accumulated < 0 || p.accumulated > p.cost) throw new FixedAssetError('Accumulated depreciation must be between zero and cost.');
  if (p.proceeds < 0) throw new FixedAssetError('Proceeds cannot be negative.');
  const bookValue = p.cost - p.accumulated;
  return { bookValue, gainLoss: p.proceeds - bookValue };
}

/**
 * US GAAP impairment of assets held for use: impaired when the carrying amount
 * exceeds the undiscounted future cash flows; the loss writes the asset down
 * to fair value.
 */
export function impairment(p: { carrying: Minor; undiscountedCashFlows: Minor; fairValue: Minor }): { impaired: boolean; loss: Minor } {
  const impaired = p.carrying > p.undiscountedCashFlows;
  return { impaired, loss: impaired ? Math.max(0, p.carrying - p.fairValue) : 0 };
}

/** A change in estimate is applied prospectively: spread the remaining depreciable amount over the remaining life. */
export function revisedDepreciation(p: { bookValue: Minor; newSalvage: Minor; remainingYears: number }): Minor {
  if (!(p.remainingYears > 0)) throw new FixedAssetError('Remaining life must be positive.');
  if (p.newSalvage > p.bookValue) throw new FixedAssetError('Salvage value cannot exceed book value.');
  return divRound(p.bookValue - p.newSalvage, p.remainingYears);
}
