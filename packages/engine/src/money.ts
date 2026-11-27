/**
 * Money handling.
 *
 * All amounts are stored and computed as **integer minor units** (cents for USD;
 * LBP is normally configured with 0 minor units). Integer arithmetic on safe
 * integers is exact, so totals never drift the way floating-point dollars do.
 */

/** An amount in integer minor units (e.g. 1234 = $12.34 when minorUnits = 2). */
export type Minor = number;

export const MAX_MINOR = Number.MAX_SAFE_INTEGER;

export function isMinor(value: unknown): value is Minor {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function assertMinor(value: number, label = 'amount'): asserts value is Minor {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(
      `${label} must be a whole number of minor units between ±${MAX_MINOR}; received ${String(value)}`,
    );
  }
}

/** Exact sum; throws if any input or the result leaves the safe-integer range. */
export function sumMinor(values: Iterable<Minor>): Minor {
  let total = 0;
  for (const v of values) {
    assertMinor(v);
    total += v;
    assertMinor(total, 'sum');
  }
  return total;
}

export type RoundingMode = 'half_up' | 'half_even';

/**
 * Integer division with rounding, computed exactly with BigInt.
 * `half_up` rounds .5 away from zero (the usual accounting convention);
 * `half_even` is banker's rounding.
 */
export function divRound(numerator: number, denominator: number, mode: RoundingMode = 'half_up'): Minor {
  assertMinor(numerator, 'numerator');
  assertMinor(denominator, 'denominator');
  if (denominator === 0) throw new RangeError('Division by zero');
  let n = BigInt(numerator);
  let d = BigInt(denominator);
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const negative = n < 0n;
  const abs = negative ? -n : n;
  let q = abs / d;
  const twiceRemainder = (abs % d) * 2n;
  if (twiceRemainder > d || (twiceRemainder === d && (mode === 'half_up' || q % 2n === 1n))) {
    q += 1n;
  }
  const result = Number(negative ? -q : q);
  assertMinor(result, 'result');
  return result;
}

/**
 * Split `total` across integer `weights` so the parts always add back to
 * `total` exactly (largest-remainder method; ties go to the earliest weight).
 * Scale fractional weights to integers before calling.
 */
export function allocate(total: Minor, weights: readonly number[]): Minor[] {
  assertMinor(total, 'total');
  if (weights.length === 0) throw new RangeError('allocate() needs at least one weight');
  weights.forEach((w, i) => {
    if (!Number.isSafeInteger(w) || w < 0) throw new RangeError(`weight ${i} must be a non-negative safe integer`);
  });
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) throw new RangeError('allocate() weights must not all be zero');

  const sign = total < 0 ? -1n : 1n;
  const absTotal = BigInt(Math.abs(total));
  const sumBig = BigInt(weightSum);
  const parts = weights.map((w) => (absTotal * BigInt(w)) / sumBig);
  const remainders = weights.map((w, i) => ({ i, r: (absTotal * BigInt(w)) % sumBig }));
  let leftover = absTotal - parts.reduce((a, b) => a + b, 0n);
  remainders.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  for (const { i } of remainders) {
    if (leftover === 0n) break;
    parts[i] = (parts[i] as bigint) + 1n;
    leftover -= 1n;
  }
  return parts.map((p) => Number(p * sign));
}

/**
 * Parse user input such as "1,234.56", "-12.5", "$40" or "(12.50)" (accounting
 * negative) into minor units. Rejects input with more decimals than the
 * currency allows instead of silently rounding it.
 */
export function parseMoney(text: string, minorUnits = 2): Minor {
  let s = text.trim().replace(/[\s,$€£]/g, '');
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  }
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) throw new SyntaxError(`"${text}" is not a valid amount`);
  const whole = m[1] as string;
  const frac = m[2] ?? '';
  if (frac.length > minorUnits) {
    throw new RangeError(`"${text}" has more than ${minorUnits} decimal place(s)`);
  }
  const big = BigInt(whole + frac.padEnd(minorUnits, '0'));
  const value = Number(negative ? -big : big);
  assertMinor(value);
  return value;
}

export interface FormatMoneyOptions {
  currency?: string;
  minorUnits?: number;
  locale?: string;
  /** Show negatives as (1,234.00) instead of -1,234.00. */
  accounting?: boolean;
  /** Include the currency symbol/code. */
  symbol?: boolean;
}

/** Exact formatting (builds a decimal string, so no float rounding is involved). */
export function formatMoney(amount: Minor, options: FormatMoneyOptions = {}): string {
  assertMinor(amount);
  const { currency = 'USD', minorUnits = 2, locale = 'en-US', accounting = false, symbol = true } = options;
  const negative = amount < 0;
  const digits = BigInt(Math.abs(amount)).toString().padStart(minorUnits + 1, '0');
  const decimal =
    minorUnits > 0
      ? `${digits.slice(0, digits.length - minorUnits)}.${digits.slice(digits.length - minorUnits)}`
      : digits;
  const nf = new Intl.NumberFormat(locale, {
    ...(symbol ? { style: 'currency' as const, currency } : { style: 'decimal' as const }),
    minimumFractionDigits: minorUnits,
    maximumFractionDigits: minorUnits,
  });
  const body = nf.format(decimal as Intl.StringNumericLiteral);
  if (!negative) return body;
  return accounting ? `(${body})` : `-${body}`;
}
