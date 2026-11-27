import { describe, expect, it } from 'vitest';
import { allocateDividend, bookValuePerShare, earningsPerShare, stockDividend, treasuryReissue, weightedAverageShares } from '../src';

const $ = (d: number) => Math.round(d * 100);
// 10,000 shares of 6%, $100 par preferred: $60,000 a year.
const pref = { shares: 10000, par: $(100), rateBp: 600, cumulative: true, yearsInArrears: 2 };

describe('equity (hand-computed)', () => {
  it('cumulative preferred takes arrears first', () => {
    expect(allocateDividend($(200000), pref)).toEqual({ arrears: $(120000), preferredCurrent: $(60000), preferred: $(180000), common: $(20000), arrearsRemaining: 0 });
    expect(allocateDividend($(100000), pref)).toMatchObject({ preferred: $(100000), common: 0, arrearsRemaining: $(80000) });
    expect(allocateDividend($(200000), { ...pref, cumulative: false })).toMatchObject({ preferred: $(60000), common: $(140000), arrearsRemaining: 0 });
  });
  it('small vs large stock dividends', () => {
    expect(stockDividend({ sharesOutstanding: 50000, percent: 10, par: $(1), marketPrice: $(15) })).toEqual({ newShares: 5000, small: true, retainedEarnings: $(75000), commonStock: $(5000), apic: $(70000) });
    expect(stockDividend({ sharesOutstanding: 50000, percent: 50, par: $(1), marketPrice: $(15) })).toMatchObject({ small: false, retainedEarnings: $(25000), apic: 0 });
  });
  it('treasury stock reissued above and below cost', () => {
    expect(treasuryReissue({ shares: 100, costPerShare: $(30), pricePerShare: $(36), apicTreasuryBalance: 0 })).toEqual({ cash: $(3600), treasury: $(3000), apicTreasury: $(600), retainedEarnings: 0 });
    expect(treasuryReissue({ shares: 100, costPerShare: $(30), pricePerShare: $(25), apicTreasuryBalance: $(200) })).toEqual({ cash: $(2500), treasury: $(3000), apicTreasury: -$(200), retainedEarnings: -$(300) });
  });
  it('book value per share', () => {
    expect(bookValuePerShare({ totalEquity: $(2500000), preferredClaims: $(500000), commonShares: 80000 })).toBe($(25));
  });
  it('weighted-average shares and EPS', () => {
    // 100,000 shares; 30,000 issued April 1; 12,000 bought back October 1.
    const w = weightedAverageShares({ yearStart: '2026-01-01', beginningShares: 100000, changes: [{ date: '2026-04-01', kind: 'issue', shares: 30000 }, { date: '2026-10-01', kind: 'reacquire', shares: 12000 }] });
    expect(w).toBe(119500);
    // A 2-for-1 split on July 1 doubles all earlier shares.
    expect(weightedAverageShares({ yearStart: '2026-01-01', beginningShares: 100000, changes: [{ date: '2026-04-01', kind: 'issue', shares: 20000 }, { date: '2026-07-01', kind: 'split', ratio: 2 }] })).toBe(230000);
    expect(earningsPerShare({ netIncome: $(500000), preferredDividends: $(60000), weightedShares: 110000 })).toBe($(4));
  });
});
