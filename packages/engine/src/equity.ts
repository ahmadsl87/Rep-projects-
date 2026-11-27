/**
 * Stockholders' equity and earnings (Modules 11 and 12): dividend allocation
 * between preferred and common, stock dividends, treasury stock reissues,
 * book value per share, weighted-average shares and earnings per share.
 */
import { divRound, type Minor } from './money';
import type { IsoDate } from './dates';

export class EquityError extends RangeError {
  constructor(message: string) {
    super(message);
    this.name = 'EquityError';
  }
}

export interface PreferredTerms {
  shares: number;
  par: Minor;
  /** Annual dividend rate on par, basis points (600 = 6%). */
  rateBp: number;
  cumulative: boolean;
  /** Full years of preferred dividends not paid before this year (cumulative only). */
  yearsInArrears?: number;
}

export const annualPreferredDividend = (p: PreferredTerms): Minor => divRound(p.shares * p.par * p.rateBp, 10000);

/** Split a total dividend: arrears first (cumulative), then this year's preferred, then common. Non-participating preferred. */
export function allocateDividend(total: Minor, p: PreferredTerms): { arrears: Minor; preferredCurrent: Minor; preferred: Minor; common: Minor; arrearsRemaining: Minor } {
  if (!Number.isSafeInteger(total) || total < 0) throw new EquityError('The dividend must be zero or more.');
  const annual = annualPreferredDividend(p);
  const owedArrears = p.cumulative ? annual * (p.yearsInArrears ?? 0) : 0;
  const arrears = Math.min(total, owedArrears);
  const preferredCurrent = Math.min(total - arrears, annual);
  const common = total - arrears - preferredCurrent;
  const unpaidThisYear = annual - preferredCurrent;
  return { arrears, preferredCurrent, preferred: arrears + preferredCurrent, common, arrearsRemaining: p.cumulative ? owedArrears - arrears + unpaidThisYear : 0 };
}

/**
 * A stock dividend. Small (under 20–25% of shares outstanding): recorded at
 * market value; large: at par. LedgerLab treats under 20% as small, the most
 * common textbook threshold; instructors may use 25%.
 */
export function stockDividend(p: { sharesOutstanding: number; percent: number; par: Minor; marketPrice: Minor; smallThresholdPercent?: number }): { newShares: number; small: boolean; retainedEarnings: Minor; commonStock: Minor; apic: Minor } {
  const newShares = Math.round((p.sharesOutstanding * p.percent) / 100);
  const small = p.percent < (p.smallThresholdPercent ?? 20);
  const commonStock = newShares * p.par;
  const retainedEarnings = small ? newShares * p.marketPrice : commonStock;
  return { newShares, small, retainedEarnings, commonStock, apic: retainedEarnings - commonStock };
}

/**
 * Reissuing treasury stock. Above cost: the excess is credited to Paid-in
 * Capital from Treasury Stock. Below cost: the shortfall is debited to that
 * account up to its balance, then to Retained Earnings.
 */
export function treasuryReissue(p: { shares: number; costPerShare: Minor; pricePerShare: Minor; apicTreasuryBalance: Minor }): { cash: Minor; treasury: Minor; apicTreasury: Minor; retainedEarnings: Minor } {
  const cash = p.shares * p.pricePerShare;
  const treasury = p.shares * p.costPerShare;
  const diff = cash - treasury;
  if (diff >= 0) return { cash, treasury, apicTreasury: diff, retainedEarnings: 0 };
  const fromApic = Math.min(-diff, p.apicTreasuryBalance);
  return { cash, treasury, apicTreasury: -fromApic, retainedEarnings: -(-diff - fromApic) };
}

/** Book value per common share = (total equity − preferred claims) ÷ common shares outstanding. */
export function bookValuePerShare(p: { totalEquity: Minor; preferredClaims: Minor; commonShares: number }): Minor {
  if (!(p.commonShares > 0)) throw new EquityError('Common shares outstanding must be positive.');
  return divRound(p.totalEquity - p.preferredClaims, p.commonShares);
}


/**
 * Weighted-average common shares by months outstanding. Changes are dated the
 * first of a month. Stock splits and stock dividends are applied
 * retroactively to all earlier shares (as if they had always existed).
 */
export function weightedAverageShares(p: { yearStart: IsoDate; beginningShares: number; changes: { date: IsoDate; kind: 'issue' | 'reacquire' | 'split' | 'stock_dividend'; shares?: number; ratio?: number }[] }): number {
  const months = (d: IsoDate) => {
    const m = (Number(d.slice(0, 4)) - Number(p.yearStart.slice(0, 4))) * 12 + Number(d.slice(5, 7)) - Number(p.yearStart.slice(5, 7));
    if (m < 0 || m > 12 || d.slice(8, 10) !== '01') throw new EquityError('Changes must be dated the first of a month within the year.');
    return m;
  };
  const sorted = [...p.changes].sort((a, b) => a.date.localeCompare(b.date));
  let segments: { shares: number; months: number }[] = [];
  let shares = p.beginningShares;
  let at = 0;
  for (const c of sorted) {
    const m = months(c.date);
    if (m > at) segments.push({ shares, months: m - at });
    at = Math.max(at, m);
    if (c.kind === 'issue') shares += c.shares ?? 0;
    else if (c.kind === 'reacquire') shares -= c.shares ?? 0;
    else {
      const ratio = c.kind === 'split' ? (c.ratio ?? 1) : 1 + (c.ratio ?? 0);
      shares = Math.round(shares * ratio);
      segments = segments.map((s) => ({ ...s, shares: Math.round(s.shares * ratio) }));
    }
  }
  if (at < 12) segments.push({ shares, months: 12 - at });
  return segments.reduce((s, x) => s + x.shares * x.months, 0) / 12;
}

/** Basic EPS = (net income − preferred dividends) ÷ weighted-average common shares, in minor units per share (rounded). */
export function earningsPerShare(p: { netIncome: Minor; preferredDividends: Minor; weightedShares: number }): Minor {
  if (!(p.weightedShares > 0)) throw new EquityError('Weighted-average shares must be positive.');
  return Math.round((p.netIncome - p.preferredDividends) / p.weightedShares);
}
