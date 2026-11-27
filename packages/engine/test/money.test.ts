import { describe, expect, it } from 'vitest';
import { addDays, addMonths, allocate, divRound, endOfMonth, formatMoney, isIsoDate, parseMoney, sumMinor } from '../src';

describe('divRound', () => {
  it('rounds half away from zero by default', () => {
    expect(divRound(5, 2)).toBe(3);
    expect(divRound(-5, 2)).toBe(-3);
    expect(divRound(4, 3)).toBe(1);
    expect(divRound(5, 3)).toBe(2);
  });
  it('supports banker’s rounding', () => {
    expect(divRound(5, 2, 'half_even')).toBe(2);
    expect(divRound(7, 2, 'half_even')).toBe(4);
    expect(divRound(-5, 2, 'half_even')).toBe(-2);
  });
  it('handles a negative denominator and rejects zero', () => {
    expect(divRound(10, -4)).toBe(-3);
    expect(() => divRound(1, 0)).toThrow(RangeError);
  });
  it('is exact near the safe-integer limit', () => {
    expect(divRound(Number.MAX_SAFE_INTEGER, 1)).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe('allocate', () => {
  it('splits so parts always sum to the total', () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocate(1000, [3, 7])).toEqual([300, 700]);
  });
  it('rejects bad weights', () => {
    expect(() => allocate(10, [])).toThrow();
    expect(() => allocate(10, [0, 0])).toThrow();
    expect(() => allocate(10, [1.5])).toThrow();
  });
});

describe('parseMoney / formatMoney', () => {
  it('parses common formats into cents', () => {
    expect(parseMoney('1,234.56')).toBe(123456);
    expect(parseMoney('$40')).toBe(4000);
    expect(parseMoney('-12.5')).toBe(-1250);
    expect(parseMoney('(12.50)')).toBe(-1250);
    expect(parseMoney('0.07')).toBe(7);
  });
  it('rejects too many decimals instead of rounding', () => {
    expect(() => parseMoney('1.234')).toThrow(RangeError);
    expect(() => parseMoney('abc')).toThrow(SyntaxError);
  });
  it('supports zero-decimal currencies such as LBP', () => {
    expect(parseMoney('1,500,000', 0)).toBe(1_500_000);
    expect(formatMoney(1_500_000, { currency: 'LBP', minorUnits: 0, symbol: false })).toBe('1,500,000');
  });
  it('formats exactly, including accounting negatives', () => {
    expect(formatMoney(123456)).toBe('$1,234.56');
    expect(formatMoney(-5)).toBe('-$0.05');
    expect(formatMoney(-123456, { accounting: true })).toBe('($1,234.56)');
    expect(formatMoney(900719925474099, { symbol: false })).toBe('9,007,199,254,740.99');
  });
  it('sumMinor rejects non-integers', () => {
    expect(sumMinor([1, 2, 3])).toBe(6);
    expect(() => sumMinor([1.5])).toThrow(RangeError);
  });
});

describe('dates', () => {
  it('validates real calendar dates', () => {
    expect(isIsoDate('2026-02-28')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-1-5')).toBe(false);
  });
  it('does month arithmetic with end-of-month clamping', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(endOfMonth('2028-02-10')).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
