/**
 * Financial assets (Module 7): bank reconciliation, petty cash, the
 * allowance method, receivables aging, notes receivable and securities.
 * Exact integer arithmetic; interest rates and percentages in basis points.
 */
import { addDays, type IsoDate } from './dates';
import { divRound, type Minor } from './money';

// ── Bank reconciliation ─────────────────────────────────────────────

export type BankItemKind = 'service_charge' | 'nsf' | 'interest' | 'collection' | 'book_error';

export interface BankReconInput {
  bankBalance: Minor;
  bookBalance: Minor;
  depositsInTransit: Minor[];
  outstandingChecks: Minor[];
  /** Bank-side errors: + if the bank under-recorded the balance, − if it over-recorded. */
  bankErrors?: Minor[];
  /** Items the bank has recorded but the books have not yet (signed from the company's view: + increases cash). */
  bookItems: { kind: BankItemKind; amount: Minor; description: string }[];
}

export interface BankReconResult {
  adjustedBank: Minor;
  adjustedBook: Minor;
  balanced: boolean;
  difference: Minor;
  bankSide: { label: string; amount: Minor }[];
  bookSide: { label: string; amount: Minor }[];
}

export function bankReconciliation(r: BankReconInput): BankReconResult {
  const sum = (xs: Minor[] = []) => xs.reduce((s, x) => s + x, 0);
  const bankSide = [
    { label: 'Balance per bank statement', amount: r.bankBalance },
    ...r.depositsInTransit.map((a) => ({ label: 'Add: deposit in transit', amount: a })),
    ...r.outstandingChecks.map((a) => ({ label: 'Less: outstanding check', amount: -a })),
    ...(r.bankErrors ?? []).map((a) => ({ label: 'Bank error correction', amount: a })),
  ];
  const bookSide = [{ label: 'Balance per books', amount: r.bookBalance }, ...r.bookItems.map((i) => ({ label: i.description, amount: i.amount }))];
  const adjustedBank = r.bankBalance + sum(r.depositsInTransit) - sum(r.outstandingChecks) + sum(r.bankErrors);
  const adjustedBook = r.bookBalance + sum(r.bookItems.map((i) => i.amount));
  return { adjustedBank, adjustedBook, balanced: adjustedBank === adjustedBook, difference: adjustedBank - adjustedBook, bankSide, bookSide };
}

// ── Petty cash ──────────────────────────────────────────────────────

/**
 * Replenish the fund back to its full amount. Cash short/over is the
 * difference between what the receipts explain and what is missing from the fund.
 * Returns the cash to write a check for and the short (+) or over (−) amount.
 */
export function pettyCashReplenishment(p: { fund: Minor; cashOnHand: Minor; receipts: Minor[] }): { replenish: Minor; shortOver: Minor } {
  const replenish = p.fund - p.cashOnHand;
  const explained = p.receipts.reduce((s, x) => s + x, 0);
  return { replenish, shortOver: replenish - explained };
}

// ── Receivables ─────────────────────────────────────────────────────

/** Percentage-of-sales (income statement) approach: bad debt expense = % of credit sales. */
export function percentOfSales(creditSales: Minor, rateBp: number): Minor {
  return divRound(creditSales * rateBp, 10000);
}

export interface AgingBucket {
  label: string;
  amount: Minor;
  /** Estimated uncollectible percentage, basis points. */
  rateBp: number;
}

/**
 * Aging (balance sheet) approach: the allowance should equal the estimate.
 * `allowanceBalance` is the current balance as a credit-positive number
 * (a debit balance, after heavy write-offs, is negative).
 */
export function agingAllowance(buckets: AgingBucket[], allowanceBalance: Minor): { required: Minor; adjustment: Minor; lines: { label: string; amount: Minor; estimate: Minor }[] } {
  const lines = buckets.map((b) => ({ label: b.label, amount: b.amount, estimate: divRound(b.amount * b.rateBp, 10000) }));
  const required = lines.reduce((s, l) => s + l.estimate, 0);
  return { required, adjustment: required - allowanceBalance, lines };
}

export const AGING_BUCKETS = ['Current', '1–30 days past due', '31–60 days past due', '61–90 days past due', 'Over 90 days past due'] as const;

/** Bucket index for an invoice due on `due`, viewed on `asOf`. */
export function agingBucket(due: IsoDate, asOf: IsoDate): number {
  const days = Math.round((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${due}T00:00:00Z`)) / 86400000);
  if (days <= 0) return 0;
  if (days <= 30) return 1;
  if (days <= 60) return 2;
  if (days <= 90) return 3;
  return 4;
}

// ── Notes receivable ────────────────────────────────────────────────

/** Interest and maturity value of a note (days on a 360-day year, the usual business convention). */
export function noteMaturity(p: { principal: Minor; rateBp: number; days: number; issued: IsoDate }): { interest: Minor; maturityValue: Minor; maturityDate: IsoDate } {
  const interest = divRound(p.principal * p.rateBp * p.days, 10000 * 360);
  return { interest, maturityValue: p.principal + interest, maturityDate: addDays(p.issued, p.days) };
}

// ── Marketable securities ───────────────────────────────────────────

export type SecurityClass = 'equity' | 'trading_debt' | 'afs_debt' | 'htm_debt';

/**
 * Fair-value adjustment under current US GAAP (ASU 2016-01):
 *  - equity securities and trading debt securities: unrealized gains and losses in net income;
 *  - available-for-sale debt securities: in other comprehensive income (accumulated in equity, AOCI);
 *  - held-to-maturity debt securities: carried at amortized cost (no adjustment).
 */
export function fairValueAdjustment(p: { carrying: Minor; fairValue: Minor; classification: SecurityClass }): { change: Minor; reportedIn: 'net_income' | 'oci' | 'none' } {
  if (p.classification === 'htm_debt') return { change: 0, reportedIn: 'none' };
  return { change: p.fairValue - p.carrying, reportedIn: p.classification === 'afs_debt' ? 'oci' : 'net_income' };
}
