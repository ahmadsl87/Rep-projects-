# M10: Modules 11 and 12, stockholders' equity, income and retained earnings

## Engine (`equity.ts`)
- **Dividends and stock:**
  - `allocateDividend` splits a dividend between preferred and common stock. Cumulative arrears are paid first, then this year's preferred dividend, then common. Preferred stock is non-participating.
  - `stockDividend`: a dividend under 20% is treated as small and recorded at market value; larger ones are recorded at par. The 20% threshold can be changed.
  - `treasuryReissue` applies the cost method. A shortfall is charged to Paid-in Capital from Treasury Stock first, then to Retained Earnings.
- **Per-share figures:**
  - `bookValuePerShare`.
  - `weightedAverageShares` weights shares by months outstanding. Splits and stock dividends are applied retroactively.
  - `earningsPerShare` gives basic EPS.
- **Hand-computed checks:**
  - **Preferred dividends** (6%, $100 par, 10,000 shares, cumulative, 2 years in arrears): a $200,000 dividend gives preferred $180,000 and common $20,000. A $100,000 dividend leaves $80,000 still in arrears.
  - **Stock dividends** (50,000 shares, $1 par, $15 market): a 10% dividend debits retained earnings $75,000. A 50% dividend debits it $25,000.
  - **Treasury stock** costing $30 a share, reissued at $25 with $200 of treasury paid-in capital: $200 comes from paid-in capital and $300 from retained earnings.
  - **Weighted shares:** 119,500 with an April issue and an October buyback; 230,000 with a 2-for-1 split in July.
  - **EPS:** ($500,000 − $60,000) ÷ 110,000 = $4.00.

## App
- Reports → Schedules → **Preferred dividends**: a calculator for dividend allocation and arrears.

## Content
- **Module 11:**
  - Lessons (4): corporations and capital stock; preferred stock and cash dividends; treasury stock and book value; a worked equity section.
  - Exercises (6): issuing stock (journal); dividend allocation; treasury stock (journal); classifying equity items; case: preparing the equity section; case: declaring and paying a dividend (journal).
- **Module 12:**
  - Lessons (4): reporting results (discontinued operations, OCI, prior-period adjustments, changes in principle and estimate); EPS; stock dividends, splits and retained earnings; worked weighted-shares example.
  - Exercises (6): where items are reported (classify); stock dividend (journal); weighted shares and EPS; statement of retained earnings; case: EPS with a split; case: effects on equity.

## Notes
- Cash dividends are debited to the **Dividends** account, which is closed to retained earnings. Stock dividends are debited directly to **Retained Earnings**, as many textbooks do. The textbook may use one approach for both; this has **not been checked** against the 18th edition.
- The small/large stock-dividend threshold is 20–25% under GAAP. LedgerLab uses 20%.
