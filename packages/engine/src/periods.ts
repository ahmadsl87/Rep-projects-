/** Fiscal years and accounting periods. */
import { addDays, addMonths, assertIsoDate, type IsoDate } from './dates';

export type PeriodStatus = 'open' | 'closed' | 'locked';

export interface FiscalYear {
  readonly id: string;
  readonly label: string;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  readonly status: 'open' | 'closed';
}

export interface Period {
  readonly id: string;
  readonly fiscalYearId: string;
  readonly periodNo: number;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate;
  /** open: posting allowed. closed: blocked but can be reopened. locked: permanently blocked. */
  readonly status: PeriodStatus;
}

export interface MakeFiscalYearOptions {
  id?: string;
  label?: string;
  /** Number of monthly periods (default 12). */
  months?: number;
}

/** Create a fiscal year of monthly periods starting on `startDate` (normally the 1st of a month). */
export function makeFiscalYear(startDate: IsoDate, options: MakeFiscalYearOptions = {}): { fiscalYear: FiscalYear; periods: Period[] } {
  assertIsoDate(startDate, 'startDate');
  const months = options.months ?? 12;
  const id = options.id ?? `FY${startDate.slice(0, 4)}`;
  const endDate = addDays(addMonths(startDate, months), -1);
  const fiscalYear: FiscalYear = Object.freeze({ id, label: options.label ?? id, startDate, endDate, status: 'open' });
  const periods: Period[] = [];
  for (let i = 0; i < months; i++) {
    const start = addMonths(startDate, i);
    periods.push(
      Object.freeze({
        id: `${id}-P${String(i + 1).padStart(2, '0')}`,
        fiscalYearId: id,
        periodNo: i + 1,
        startDate: start,
        endDate: addDays(addMonths(startDate, i + 1), -1),
        status: 'open' as const,
      }),
    );
  }
  return { fiscalYear, periods };
}

export function findPeriod(periods: Iterable<Period>, date: IsoDate): Period | undefined {
  for (const p of periods) {
    if (date >= p.startDate && date <= p.endDate) return p;
  }
  return undefined;
}
