# M0: Accounting engine core

Package: `packages/engine` (`@ledgerlab/engine`). Pure TypeScript, with no runtime dependencies, no UI and no database.

## What it contains

| File | Purpose |
|---|---|
| `money.ts` | Integer minor-unit money, exact `divRound` (half-up / banker's), `allocate` (largest remainder), `parseMoney`, `formatMoney` (exact, accounting negatives, LBP with 0 decimals) |
| `dates.ts` | ISO `YYYY-MM-DD` date helpers (UTC, end-of-month clamping) |
| `accounts.ts` | Account types, 32 subtypes (they drive normal balances, contra/temporary flags, statement layout), `Chart` with validation |
| `periods.ts` | Fiscal years and monthly periods (open / closed / locked) |
| `journal.ts` | Entry types, `validateEntry()`: blocking errors and teaching warnings with plain-language explanations |
| `balances.ts` | Aggregates journal lines into account totals; every report builds on this |
| `ledger.ts` | Running-balance account ledger and T-account view |
| `trialBalance.ts` | Unadjusted, adjusted and post-closing trial balances |
| `statements/` | Income statement (multi-step and single-step), statement of retained earnings, classified balance sheet |
| `closing.ts` | Closing entries (Income Summary method or direct method) |
| `book.ts` | In-memory company `Book`: posting, immutability, voiding by reversal, period control, year-end close, audit log |

## Rules enforced

- Debits must equal credits. When they do not, the message gives the totals and the difference, plus a hint when one applies: a line that may be on the wrong side, a missing line, or digits that may have been transposed.
- An entry needs at least two lines. Each line has exactly one side and a positive whole-cent amount. Header accounts and inactive accounts cannot be posted to. The date must be a real date in an open period.
- Posted entries are frozen. Voiding posts an exact reversal and marks the original `void`. Both entries stay in all reports, where they net to zero.
- Entry numbers are sequential with no gaps; a failed post does not use up a number.
- A closed period can be reopened unless its fiscal year has been closed. A locked period can never be reopened.

## Teaching warnings (non-blocking)

Revenue debited · expense credited · Dividends credited outside closing · Retained Earnings posted directly (except correcting/opening entries) · Income Summary used outside closing · an adjusting entry that touches Cash · a closing entry that touches a permanent account · the same account debited and credited in one entry.

## Hand-computed test scenario: Cedar Lane Pet Grooming (invented), January 2026

Transactions: stock issued for $20,000; equipment bought for $12,000 ($4,000 cash plus an $8,000 6% note); 12 months of insurance prepaid for $2,400; supplies bought on account for $900; customer prepayment of $3,000; services billed on account $5,500; cash services $2,100; rent $1,500; salaries $2,000; collections $3,200; $500 paid on account; dividend $600.

Adjustments (Jan 31): insurance expired $200 · supplies used $550 ($350 on hand) · depreciation $200 ($12,000 / 60 months, no salvage) · unearned revenue earned $1,000 · accrued salaries $400 · accrued interest $40 ($8,000 × 6% × 1/12) · unbilled revenue $300.

| Check | Expected |
|---|---|
| Cash balance | $17,300 |
| Unadjusted TB totals | $39,000 |
| Adjusted TB totals | $39,940 |
| Revenue | $8,900 |
| Operating expenses | $4,850 (salaries 2,400; rent 1,500; supplies 550; insurance 200; depreciation 200) |
| Operating income | $4,050 |
| Interest expense | $40 |
| Net income | $4,010 (it would be $4,100 without the adjustments) |
| Ending retained earnings | 0 + 4,010 − 600 = $3,410 |
| Current assets | 17,300 + 2,600 + 350 + 2,200 = $22,450 |
| Equipment, net | 12,000 − 200 = $11,800 |
| Total assets | $34,250 |
| Liabilities | current 2,840 (AP 400, salaries 400, unearned 2,000, interest 40) + note 8,000 = $10,840 |
| Equity | 20,000 + 3,410 = $23,410 |
| Post-closing TB totals | $34,450 |

## Invariants checked by property-based tests (fast-check, random valid entries)

1. Every trial balance balances, for every kind and every date.
2. Assets = Liabilities + Equity on every date.
3. Ending RE on the RE statement = RE as of that date = the RE line on the balance sheet, and net income agrees with the income statement.
4. Multi-step and single-step net income agree.
5. After closing: no temporary account has a balance, the post-closing TB balances, and RE, total assets and total equity are unchanged.
6. Voiding an entry restores every account balance.

Mutation check: two bugs were planted on purpose, one skipping the dividends closing entry and one ignoring contra-account signs on the balance sheet. Each one made 5 tests fail.

## Design notes and deviations from the architecture document

- `accounts` gains a **`contra_of_id`** column. It links a contra account to the account it is shown against, for example Accumulated Depreciation under Equipment. The M1 migration will include it.
- The income statement excludes closing entries, so a closed year still reports its results.
- Retained earnings on the balance sheet = the RE account + all temporary accounts not yet closed. The statements therefore balance at any date, before or after closing.
- The trial balance option `periodStart` makes sure adjusting and closing entries from earlier, finished periods are still counted in a later period's unadjusted trial balance.
- Discontinued operations, EPS and OCI presentation are left to Module 12 (M10), and the cash flow statement to M11, as planned.
