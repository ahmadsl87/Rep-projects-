import { describe, expect, it } from 'vitest';
import { accumulatedThrough, depreciationSchedule, depreciationStart, disposal, impairment, revisedDepreciation, type AssetSpec } from '../src';

const $ = (d: number) => Math.round(d * 100);
// Hand-computed: cost $50,000, salvage $5,000, 5 years, in service April 1, 2026, December year end.
const base: AssetSpec = { cost: $(50000), salvage: $(5000), lifeYears: 5, method: 'straight_line', inService: '2026-04-01' };

describe('depreciation schedules (hand-computed)', () => {
  it('straight-line with partial first and last years', () => {
    const s = depreciationSchedule(base);
    expect(s.map((r) => [r.periodEnd, r.months, r.depreciation / 100])).toEqual([
      ['2026-12-31', 9, 6750], ['2027-12-31', 12, 9000], ['2028-12-31', 12, 9000], ['2029-12-31', 12, 9000], ['2030-12-31', 12, 9000], ['2031-03-31', 3, 2250],
    ]);
    expect(s.at(-1)!.bookValue).toBe($(5000));
  });
  it('double-declining balance never goes below salvage', () => {
    const s = depreciationSchedule({ ...base, method: 'declining_balance', factor: 2 });
    expect(s.map((r) => r.depreciation / 100)).toEqual([15000, 14000, 8400, 5040, 2560, 0]);
    expect(s.at(-1)!.bookValue).toBe($(5000));
  });
  it('units of output: $0.45 per unit', () => {
    const s = depreciationSchedule({ ...base, method: 'units_of_output', totalUnits: 100000 }, { unitsByYear: [18000, 30000, 25000, 20000, 20000, 5000] });
    expect(s.map((r) => r.depreciation / 100)).toEqual([8100, 13500, 11250, 9000, 3150, 0]);
    expect(s.at(-1)!.bookValue).toBe($(5000));
  });
  it('mid-month convention and a June fiscal year end', () => {
    expect(depreciationStart('2026-04-15')).toBe('2026-04-01');
    expect(depreciationStart('2026-04-20')).toBe('2026-05-01');
    const s = depreciationSchedule({ ...base, inService: '2026-04-20' }, { fiscalYearEndMonth: 6 });
    expect(s[0]).toMatchObject({ periodEnd: '2026-06-30', months: 2, depreciation: $(1500) });
  });
  it('accumulated through any date', () => {
    expect(accumulatedThrough(base, '2026-06-30')).toBe($(2250));
    expect(accumulatedThrough(base, '2026-06-29')).toBe($(1500));
    expect(accumulatedThrough(base, '2027-12-31')).toBe($(15750));
    expect(accumulatedThrough({ ...base, method: 'declining_balance', factor: 2 }, '2027-03-31')).toBe($(18500));
  });
});

describe('disposals, impairment, revisions', () => {
  it('sale at a loss', () => expect(disposal({ cost: $(50000), accumulated: $(36000), proceeds: $(12000) })).toEqual({ bookValue: $(14000), gainLoss: -$(2000) }));
  it('impairment uses undiscounted cash flows to test and fair value to measure', () => {
    expect(impairment({ carrying: $(80000), undiscountedCashFlows: $(70000), fairValue: $(55000) })).toEqual({ impaired: true, loss: $(25000) });
    expect(impairment({ carrying: $(80000), undiscountedCashFlows: $(90000), fairValue: $(55000) })).toEqual({ impaired: false, loss: 0 });
  });
  it('a change in estimate is prospective', () => expect(revisedDepreciation({ bookValue: $(30000), newSalvage: $(2000), remainingYears: 4 })).toBe($(7000)));
});
