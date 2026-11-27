/**
 * "Cedar Lane Pet Grooming", an invented service corporation, January 2026.
 * The expected figures in the tests were computed by hand (see docs/modules/M0-engine.md).
 */
import { Book, cr, dr, makeFiscalYear, type DraftEntry } from '../../src';
import { $, serviceChart } from './chart';

const je = (date: string, memo: string, lines: DraftEntry['lines'], entryType: DraftEntry['entryType'] = 'standard'): DraftEntry => ({
  date,
  memo,
  lines,
  entryType,
});

export const JANUARY_TRANSACTIONS: DraftEntry[] = [
  je('2026-01-01', 'Issued common stock for cash', [dr('1010', $(20000)), cr('3010', $(20000))]),
  je('2026-01-02', 'Bought grooming equipment: cash and a 6% note', [dr('1700', $(12000)), cr('1010', $(4000)), cr('2600', $(8000))]),
  je('2026-01-03', 'Paid 12 months of insurance in advance', [dr('1400', $(2400)), cr('1010', $(2400))]),
  je('2026-01-05', 'Bought supplies on account', [dr('1300', $(900)), cr('2010', $(900))]),
  je('2026-01-10', 'Customer prepaid for grooming packages', [dr('1010', $(3000)), cr('2300', $(3000))]),
  je('2026-01-15', 'Grooming services billed on account', [dr('1200', $(5500)), cr('4010', $(5500))]),
  je('2026-01-20', 'Cash grooming services', [dr('1010', $(2100)), cr('4010', $(2100))]),
  je('2026-01-25', 'Paid January rent', [dr('6020', $(1500)), cr('1010', $(1500))]),
  je('2026-01-28', 'Paid salaries', [dr('6010', $(2000)), cr('1010', $(2000))]),
  je('2026-01-29', 'Collected from customers on account', [dr('1010', $(3200)), cr('1200', $(3200))]),
  je('2026-01-30', 'Paid part of the supplies bill', [dr('2010', $(500)), cr('1010', $(500))]),
  je('2026-01-31', 'Declared and paid a cash dividend', [dr('3300', $(600)), cr('1010', $(600))]),
];

export const JANUARY_ADJUSTMENTS: DraftEntry[] = [
  je('2026-01-31', 'Insurance expired: $2,400 / 12', [dr('6040', $(200)), cr('1400', $(200))], 'adjusting'),
  je('2026-01-31', 'Supplies used: $900 − $350 on hand', [dr('6030', $(550)), cr('1300', $(550))], 'adjusting'),
  je('2026-01-31', 'Depreciation: $12,000 / 60 months', [dr('6050', $(200)), cr('1710', $(200))], 'adjusting'),
  je('2026-01-31', 'Earned part of the prepaid packages', [dr('2300', $(1000)), cr('4010', $(1000))], 'adjusting'),
  je('2026-01-31', 'Salaries earned but unpaid', [dr('6010', $(400)), cr('2100', $(400))], 'adjusting'),
  je('2026-01-31', 'Accrued interest: $8,000 × 6% × 1/12', [dr('7010', $(40)), cr('2510', $(40))], 'adjusting'),
  je('2026-01-31', 'Services performed, not yet billed', [dr('1200', $(300)), cr('4010', $(300))], 'adjusting'),
];

export function cedarLaneBook(options: { adjust?: boolean } = {}): Book {
  const fy2026 = makeFiscalYear('2026-01-01');
  const fy2027 = makeFiscalYear('2027-01-01');
  let n = 0;
  const book = new Book({
    chart: serviceChart(),
    fiscalYears: [fy2026, fy2027],
    newId: () => `je-${++n}`,
    now: () => '2026-02-01T00:00:00.000Z',
    user: 'tester',
  });
  for (const e of JANUARY_TRANSACTIONS) book.postOrThrow(e);
  if (options.adjust ?? true) for (const e of JANUARY_ADJUSTMENTS) book.postOrThrow(e);
  return book;
}
