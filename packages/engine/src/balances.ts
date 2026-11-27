/** Aggregating journal lines into account totals. All reports build on this. */
import type { Account, NormalBalance } from './accounts';
import { isWithin, type IsoDate } from './dates';
import type { EntryType, ReportEntry } from './journal';
import type { Minor } from './money';

export interface EntryFilter {
  from?: IsoDate;
  to?: IsoDate;
  excludeTypes?: readonly EntryType[];
}

export interface Totals {
  debit: Minor;
  credit: Minor;
}

export function matchesFilter(entry: ReportEntry, filter: EntryFilter = {}): boolean {
  return isWithin(entry.date, filter.from, filter.to) && !(filter.excludeTypes?.includes(entry.entryType) ?? false);
}

/** Sum debits and credits per account over the entries that match the filter. */
export function accountTotals(entries: Iterable<ReportEntry>, filter: EntryFilter = {}): Map<string, Totals> {
  const totals = new Map<string, Totals>();
  for (const e of entries) {
    if (!matchesFilter(e, filter)) continue;
    for (const l of e.lines) {
      const t = totals.get(l.accountId) ?? { debit: 0, credit: 0 };
      t.debit += l.debit;
      t.credit += l.credit;
      totals.set(l.accountId, t);
    }
  }
  return totals;
}

/** Balance in the direction of `normal` (positive = on the normal side). */
export function naturalAmount(normal: NormalBalance, t: Totals | undefined): Minor {
  if (!t) return 0;
  return normal === 'debit' ? t.debit - t.credit : t.credit - t.debit;
}

/** Signed balance on the account's own normal side (a contra asset with a credit balance is positive). */
export function accountBalance(account: Account, totals: ReadonlyMap<string, Totals>): Minor {
  return naturalAmount(account.normalBalance, totals.get(account.id));
}

/** Debit-minus-credit balance (positive = debit balance). */
export function debitBalance(t: Totals | undefined): Minor {
  return t ? t.debit - t.credit : 0;
}
