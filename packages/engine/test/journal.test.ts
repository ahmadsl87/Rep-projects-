import { describe, expect, it } from 'vitest';
import { cr, dr, makeFiscalYear, validateEntry, type DraftEntry, type IssueCode } from '../src';
import { $, fullChart } from './fixtures/chart';

const chart = fullChart();
const { periods } = makeFiscalYear('2026-01-01');
const ctx = { chart, periods };
const entry = (lines: DraftEntry['lines'], extra: Partial<DraftEntry> = {}): DraftEntry => ({
  date: '2026-03-15',
  entryType: 'standard',
  lines,
  ...extra,
});
const codes = (e: DraftEntry, c = ctx) => {
  const r = validateEntry(e, c);
  return { errors: r.errors.map((i) => i.code), warnings: r.warnings.map((i) => i.code), r };
};

describe('validateEntry: errors', () => {
  it('accepts a simple balanced entry', () => {
    const { r } = codes(entry([dr('1010', $(500)), cr('4010', $(500))]));
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r).toMatchObject({ totalDebit: 50000, totalCredit: 50000, difference: 0 });
  });

  it('rejects unbalanced entries and explains the double-entry rule', () => {
    const { r, errors } = codes(entry([dr('1010', $(500)), cr('4010', $(400))]));
    expect(errors).toEqual(['JE_UNBALANCED']);
    expect(r.ok).toBe(false);
    expect(r.errors[0]?.message).toMatch(/Debits total \$500\.00 and credits total \$400\.00, a difference of \$100\.00/);
    expect(r.difference).toBe($(100));
  });

  it('hints that a line may be on the wrong side when the difference is twice a line', () => {
    // intended: Dr Cash 300, Cr Revenue 300 + Cr AR? -> student put AR on the debit side
    const { r } = codes(entry([dr('1010', $(300)), dr('1200', $(100)), cr('4010', $(200))]));
    expect(r.errors[0]?.message).toMatch(/twice the amount on Line 2/);
  });

  it('hints at transposed digits when the difference divides by 9', () => {
    const { r } = codes(entry([dr('1010', $(540)), cr('4010', $(450))]));
    expect(r.errors[0]?.message).toMatch(/transposed/);
  });

  it('hints at a missing line when the difference equals a line', () => {
    const { r } = codes(entry([dr('1010', $(250)), dr('1200', $(250)), cr('4010', $(250))]));
    expect(r.errors[0]?.message).toMatch(/equals the amount on Line 1/);
  });

  const cases: [string, DraftEntry, IssueCode][] = [
    ['too few lines', entry([dr('1010', 100)]), 'JE_TOO_FEW_LINES'],
    ['unknown account', entry([dr('9999', 100), cr('4010', 100)]), 'JE_UNKNOWN_ACCOUNT'],
    ['header account', entry([dr('1000', 100), cr('4010', 100)]), 'JE_HEADER_ACCOUNT'],
    ['inactive account', entry([dr('1999', 100), cr('4010', 100)]), 'JE_INACTIVE_ACCOUNT'],
    ['negative amount', entry([dr('1010', -100), cr('4010', -100)]), 'JE_NEGATIVE_AMOUNT'],
    ['both sides on a line', entry([{ accountId: '1010', debit: 100, credit: 100 }, cr('4010', 0)]), 'JE_LINE_BOTH_SIDES'],
    ['empty line', entry([dr('1010', 100), cr('4010', 100), dr('1200', 0)]), 'JE_LINE_EMPTY'],
    ['fractional cents', entry([dr('1010', 10.5), cr('4010', 10.5)]), 'JE_NOT_WHOLE_MINOR'],
    ['invalid date', entry([dr('1010', 100), cr('4010', 100)], { date: '2026-02-30' }), 'JE_INVALID_DATE'],
    ['date outside all periods', entry([dr('1010', 100), cr('4010', 100)], { date: '2030-01-01' }), 'JE_NO_PERIOD'],
  ];
  it.each(cases)('rejects %s', (_name, e, code) => {
    expect(codes(e).errors).toContain(code);
  });

  it('rejects posting into a closed period', () => {
    const closed = periods.map((p) => (p.periodNo === 3 ? { ...p, status: 'closed' as const } : p));
    const { errors, r } = codes(entry([dr('1010', 100), cr('4010', 100)]), { chart, periods: closed });
    expect(errors).toEqual(['JE_PERIOD_CLOSED']);
    expect(r.errors[0]?.message).toMatch(/correcting entry in an open period/);
  });

  it('skips period checks when no periods are supplied', () => {
    expect(validateEntry(entry([dr('1010', 100), cr('4010', 100)], { date: '2099-01-01' }), { chart }).ok).toBe(true);
  });
});

describe('validateEntry: teaching warnings', () => {
  it('warns when revenue is debited (but allows posting)', () => {
    const { r, warnings } = codes(entry([dr('4010', 100), cr('1010', 100)]));
    expect(r.ok).toBe(true);
    expect(warnings).toEqual(['JE_REVENUE_DEBITED']);
  });
  it('does not warn for a contra-revenue debit (sales return)', () => {
    expect(codes(entry([dr('4110', 100), cr('1200', 100)])).warnings).toEqual([]);
  });
  it('warns when an expense is credited', () => {
    expect(codes(entry([dr('1010', 100), cr('6020', 100)])).warnings).toEqual(['JE_EXPENSE_CREDITED']);
  });
  it('allows flipped sides in reversing and correcting entries', () => {
    expect(codes(entry([dr('2100', 100), cr('6010', 100)], { entryType: 'reversing' })).warnings).toEqual([]);
  });
  it('warns when Dividends is credited outside closing', () => {
    expect(codes(entry([dr('1010', 100), cr('3300', 100)])).warnings).toEqual(['JE_DIVIDENDS_CREDITED']);
  });
  it('warns on direct Retained Earnings postings unless correcting', () => {
    expect(codes(entry([dr('3200', 100), cr('1010', 100)])).warnings).toEqual(['JE_RETAINED_EARNINGS_DIRECT']);
    expect(codes(entry([dr('3200', 100), cr('1010', 100)], { entryType: 'correcting' })).warnings).toEqual([]);
  });
  it('warns when an adjusting entry touches cash', () => {
    expect(codes(entry([dr('6040', 100), cr('1010', 100)], { entryType: 'adjusting' })).warnings).toEqual(['JE_ADJUSTING_TOUCHES_CASH']);
  });
  it('warns when Income Summary is used outside closing', () => {
    expect(codes(entry([dr('3900', 100), cr('3200', 100)], { entryType: 'opening' })).warnings).toEqual(['JE_INCOME_SUMMARY_OUTSIDE_CLOSING']);
  });
  it('warns when a closing entry touches a permanent account', () => {
    expect(codes(entry([dr('4010', 100), cr('1010', 100)], { entryType: 'closing' })).warnings).toEqual(['JE_CLOSING_PERMANENT_ACCOUNT']);
  });
  it('warns when the same account is on both sides', () => {
    expect(codes(entry([dr('1010', 300), cr('1010', 100), cr('4010', 200)])).warnings).toEqual(['JE_SAME_ACCOUNT_BOTH_SIDES']);
  });
  it('does not produce warnings when there are errors', () => {
    const r = validateEntry(entry([dr('4010', 100), cr('1010', 50)]), ctx);
    expect(r.warnings).toEqual([]);
  });
});
