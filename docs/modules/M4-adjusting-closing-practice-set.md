# M4: Modules 4–5: adjusting entries, worksheet, closing, and the service practice set

## What a student can do now

| Where | Feature |
|---|---|
| **Journal → Adjusting entries** | A wizard with seven kinds of adjustment: prepaid expense used, supplies used, straight-line depreciation, unearned revenue earned, accrued revenue, accrued expense (wages), accrued interest. It suggests the accounts and pre-fills balances from the ledger (e.g. the Supplies balance, the cost of the equipment, the note payable with the largest balance). It then shows the **calculation with the numbers filled in**, the resulting journal entry (**Show me the entry**), why the entry is needed, and **what would be misstated if the adjustment were forgotten**. Entries are posted as type *Adjusting*, dated the end of the period |
| **Reports → Worksheet** | The 10-column worksheet (trial balance, adjustments, adjusted trial balance, income statement, balance sheet) with the net income line and a balance check |
| **Company → Periods & year-end** | After posting the closing entries, the dialog shows the **post-closing trial balance** and confirms every temporary account is zero |
| **Learn → Module 4** | 4 lessons (why adjust; deferrals; accruals, including the effects of omitted adjustments; worked example), 3 guided exercises (identify the type, calculate amounts, journalize), 2 case sets (month-end close; forgotten adjustments) |
| **Learn → Module 5** | 4 lessons (statements and the classified balance sheet with working capital and current ratio; closing entries; the worksheet; worked closing example), 3 guided exercises (temporary vs permanent, journalize closing entries, classified balance sheet figures), 1 case exercise, and the **practice set** |
| **Practice set: Hillside Bicycle Courier (December)** | Opens its own company file (a business that starts December 1 with a December 31 year end, so a one-month first fiscal year). The student journalizes 13 transactions, records 7 adjustments, prepares statements and closes the year. **Four checkpoints** are graded against the student's own books. Each student gets different amounts (seeded) |

## Practice-set checkpoints

| # | Checks | Feedback |
|---|---|---|
| 1 | Unadjusted trial balance (adjusting entries excluded) | Which accounts are off, whether too high, too low or on the wrong side, and the **transactions** that affect each one |
| 2 | Adjusted trial balance | Same, now listing **adjustments** as well; also flags adjustments not entered as type Adjusting or not dated December 31 |
| 3 | Net income, ending retained earnings, total assets, total liabilities, total equity | Numeric, with recognized mistakes (e.g. subtracting dividends from net income, forgetting accumulated depreciation) |
| 4 | Year closed and post-closing trial balance | Refuses until the fiscal year is actually closed |

**Checkpoint feedback never reveals the expected amounts**, so students can't copy the answer. It says which accounts are off and on which side, and where to look. Each checkpoint result is saved to the progress database. The practice set counts as case work toward Module 5 mastery (average of its checkpoints' best scores).

## Engine additions

- `adjustments.ts`: exact integer calculators returning `{amount, formula, explanation}`; interest uses basis points and months/12 or days/360.
- `worksheet.ts`: the 10-column worksheet. A random-entry invariant test proves it always balances and that its net income equals the income statement's.
- `CompanyFile.create` accepts a short first fiscal year (`firstFiscalYearMonths`) and an `exerciseRef` linking the file to its practice set.

## Verification

| Check | Result |
|---|---|
| Engine | 104 tests (adjustment calculators with rounding cases, the worksheet against the hand-computed Cedar Lane figures: adjustments $2,690, adjusted trial balance $39,940, net income $4,010, balance sheet columns $35,050, plus a net-loss case and the random-entry invariant) |
| Grader | 16 tests, including the hidden-amount mode |
| Content | 102 tests. Every new exercise is checked over 250 seeds. The practice set is checked over 150 seeds: balanced items, positive cash, temporary accounts zero after closing, a perfect student passes all four checkpoints, and errors are pinpointed without leaking amounts. The omitted-adjustment answers agree with the lesson's table |
| Database | 60 tests (short first fiscal year, exercise reference) |
| UI end-to-end | 22 tests, all passing twice in a row. New ones: the wizard (supplies, interest, depreciation calculations and posting), worksheet and closing totals, and **a full practice set run through the UI**: 20 journal entries, all four checkpoints passed, progress shown in Learn |
| Native smoke (real binary, Linux) | Passed 3 of 3 runs with the M4 build |

**Bugs found during review and fixed:**
- Checkpoint feedback originally revealed every expected balance. It also listed adjustments at Checkpoint 1 and printed double periods.
- With nothing posted yet, the checkpoint showed 14 separate errors; it now gives one message.
- The interest wizard picked a zero-balance note ("Notes Payable, Current") instead of the note with a balance.
- Toasts piled up when several entries were posted quickly.
- Account pickers in the wizard were too narrow.

## Not done / notes

- **Demo company 1:** Cedar Lane (January posted, the seven adjustments waiting as drafts) remains the service demo. The practice set is the second, independent service company.
- **Reversing entries:** these are supported by the engine (entry type *Reversing*) but not yet taught in a lesson.
- **Content review:** as with Modules 1–3, please review the lesson wording for consistency with your course.
