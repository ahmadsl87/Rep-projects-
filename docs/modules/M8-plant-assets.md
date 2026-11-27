# M8: Module 9, plant and intangible assets

## Features
- **Fixed Assets page** (no longer a placeholder):
  - A register of plant and intangible assets. Each one records its accounts, cost, salvage value, life, method (straight-line, declining balance at 200% or 150%, or units of output) and in-service date.
  - Each asset's schedule by fiscal year.
  - **Post depreciation through a date** for all time-based assets, as one adjusting entry (source `depreciation`). Only the amount not yet posted is charged, and voided entries stop counting.
  - Units-of-output depreciation is posted from the units produced in a period.
  - **Dispose**:
    - First posts depreciation up to the disposal date.
    - Then removes the cost and accumulated depreciation, and records cash and the gain or loss.
    - A preview is shown before posting.
- Charts gained Land, Buildings (and accumulated depreciation), Patents (and accumulated amortization), Amortization Expense and Impairment Loss.
- The adjustments wizard's depreciation default now picks the depreciable asset with the largest balance.

## Engine (`fixedAssets.ts`)
- **Schedule and posting**:
  - `depreciationSchedule(spec, { fiscalYearEndMonth, unitsByYear })` builds the schedule. Every schedule ends exactly at salvage value.
  - Declining balance never goes below salvage.
  - Partial years use whole months with a mid-month convention: an asset in service by the 15th starts that month, otherwise the next month.
  - `accumulatedThrough(spec, date)` prorates the current year by completed months.
- **Disposals and estimates**:
  - `disposal` gives the gain or loss.
  - `impairment` applies the US GAAP test: recoverability on undiscounted cash flows, with the loss measured against fair value.
  - `revisedDepreciation` applies a change in estimate prospectively.
- **Hand-computed checks** ($50,000 cost, $5,000 salvage, 5 years, in service April 1):
  - Straight-line by year: 6,750 / 9,000 × 4 / 2,250.
  - Double-declining by year: 15,000 / 14,000 / 8,400 / 5,040 / 2,560 / 0.
  - Units of output at $0.45 a unit: 8,100 in year 1.
  - Selling the asset for $38,000 at June 30 of year 2 gives a $750 loss.

## Database
- Migration v3: `fixed_assets` and `fixed_asset_events`. Both are immutable, enforced by triggers.
- Each event links to its journal entry.
- Asset additions are written to the audit log (`asset_add`).

## Content: Module 9
- **Lessons (5):**
  - the cost of plant assets, including lump-sum purchases;
  - depreciation methods;
  - partial years and changes in estimates;
  - disposals, impairment and intangibles;
  - a worked example: one van, three methods, then a sale.
- **Exercises (9):**
  - capitalize or expense (classify);
  - lump-sum allocation;
  - three methods;
  - partial year;
  - record a disposal (journal);
  - revision and impairment;
  - intangibles (choice);
  - case: full schedule with gain or loss;
  - case: patent purchase and amortization (journal).

## Limitations
- Impairment is taught and calculated, but the register does not record impairments. If one is posted from the journal, the register's schedule is not revised.
- Exchanges of assets are not covered.
- The mid-month convention is a choice. Textbooks and instructors differ.
