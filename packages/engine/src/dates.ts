/**
 * Calendar dates as ISO strings ("YYYY-MM-DD"). Accounting dates have no time
 * of day or time zone, so plain strings (which also sort correctly) are safer
 * than Date objects. All arithmetic is done in UTC.
 */

export type IsoDate = string;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isIsoDate(value: unknown): value is IsoDate {
  if (typeof value !== 'string') return false;
  const m = ISO_RE.exec(value);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function assertIsoDate(value: unknown, label = 'date'): asserts value is IsoDate {
  if (!isIsoDate(value)) throw new RangeError(`${label} must be a valid YYYY-MM-DD date; received ${String(value)}`);
}

function toDate(d: IsoDate): Date {
  assertIsoDate(d);
  return new Date(`${d}T00:00:00Z`);
}

function fromDate(dt: Date): IsoDate {
  return dt.toISOString().slice(0, 10);
}

export function compareDates(a: IsoDate, b: IsoDate): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function addDays(d: IsoDate, days: number): IsoDate {
  const dt = toDate(d);
  dt.setUTCDate(dt.getUTCDate() + days);
  return fromDate(dt);
}

export function endOfMonth(d: IsoDate): IsoDate {
  const dt = toDate(d);
  return fromDate(new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)));
}

/** Add months, clamping to the end of the month (Jan 31 + 1 month = Feb 28/29). */
export function addMonths(d: IsoDate, months: number): IsoDate {
  const dt = toDate(d);
  const y = dt.getUTCFullYear();
  const m = dt.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return fromDate(new Date(Date.UTC(y, m, Math.min(dt.getUTCDate(), lastDay))));
}

export function isWithin(d: IsoDate, from: IsoDate | undefined, to: IsoDate | undefined): boolean {
  return (from === undefined || d >= from) && (to === undefined || d <= to);
}
