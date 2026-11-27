# M6: Module 7, financial assets

## Features
- **Banking** page: a bank reconciliation built from the Cash ledger.
  - Untick lines not yet on the statement; they become deposits in transit and outstanding checks.
  - Enter items only the bank has recorded: service charges, NSF checks, interest, notes collected.
  - See both sides of the reconciliation and whether they agree.
  - Post the book-side journal entries.
- **Adjusting entries → Bad debts (allowance method)**: percentage of credit sales, or aging (required balance minus the current allowance balance, handling a debit balance correctly).
- **Reports → A/R aging**: open customer invoices by age bucket, as of any date.
- Charts gained Notes Receivable, Bank Service Charges and Cash Short and Over. The corporation chart also gained Short-term Investments and Unrealized Holding Gain or Loss.

## Engine (`financialAssets.ts`)
- **Calculators:** bank reconciliation, petty cash replenishment with short/over, percentage of sales, aging allowance and buckets, note interest and maturity (360-day year).
- **Securities:** fair-value adjustments under ASU 2016-01. Equity and trading securities go to net income; available-for-sale debt to other comprehensive income; held-to-maturity debt is not adjusted.
- **Hand-computed checks:**
  - bank reconciliation $9,240 on both sides;
  - petty cash $5 short;
  - aging allowance $2,400, with adjustments of $1,700 (from a $700 credit balance) and $2,700 (from a $300 debit balance);
  - a $6,000, 8%, 90-day note: interest $120, maturity value $6,120.

## Content: Module 7
- **Lessons (5):** cash, internal control and petty cash; bank reconciliation; receivables and the allowance method (with notes receivable); marketable securities, flagging that the current rule differs from older textbooks; a worked bank reconciliation.
- **Exercises (7):**
  - bank reconciliation (numeric);
  - book-side entries (journal);
  - two allowance methods (numeric);
  - estimates, write-offs and recoveries (journal);
  - notes receivable (numeric);
  - case: securities classification;
  - case: cash and receivables combined.

## Verification
- **Unit tests:** engine 124, content 141 (every new exercise across 250 versions), grader 16, database 65.
- **End-to-end:** 26 tests, including a demo-company reconciliation (adjusted $17,281 on both sides; the Cash ledger matches after posting) and the bad-debt calculations.
