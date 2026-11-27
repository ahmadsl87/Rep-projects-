# M3: Learning framework and Modules 1–3

Packages: `packages/grader` (new), `packages/content/src/learn` (new), `packages/db` (app database), `apps/desktop/src/features/learn`.

## What a student can do

- Open **Learn** from the start screen (no company file needed) or from the sidebar inside a company.
- See all 14 modules and the appendix. Modules 1–3 are available; the others show which build step delivers them.
- Read **concept lessons**, step through **worked examples** one step at a time, and use the **accounting-equation visualizer** (Module 1).
- Do **guided practice** with step-by-step hints and a "Show the solution" option, and **case sets** without hints.
- Get **instant, specific feedback** on every item. Each exercise can be regenerated as a new version (new company, new amounts).
- Track **progress and mastery** by module. Results are saved on the computer; the learner can set a name and student ID.

## Content (all original)

| Module | Lessons | Guided practice | Case set |
|---|---|---|---|
| 1 Accounting and decision making | Users and business forms; GAAP/IFRS, conceptual framework and ethics; the accounting equation (+ visualizer); worked example | Users/forms/standard setters (choice); Which principle applies? (classify); Transaction effects on the equation | A month of transactions (equation); Judgement and ethics |
| 2 Basic financial statements | The four statements; how they fit together; worked example | Which statement? (classify); Classify cash flows; Prepare the key totals (numeric) | Find the missing amounts; Statements from balances |
| 3 The accounting cycle | Accounts, ledger, T-accounts; debit/credit rules; journal, posting, trial balance and its limits; worked example | Debit or credit?; Normal balances (from the real chart); Journalize transactions; What a trial balance catches | A month in the journal (incl. compound entries); Post and prepare the trial balance |

Exercises are generated from a seed using 17 transaction templates and pools of questions. The equation exercises derive their answers from the same journal entries the journal exercises use, so the two can never disagree.

## Grader (`@ledgerlab/grader`)

| Kind | How it grades |
|---|---|
| Journal entry | Nets each account (line order and splitting don't matter), then diagnoses: unbalanced or too few lines (engine message), **sides reversed** (explained from the account's normal balance), **wrong amount** (+ recognized common mistakes such as a decimal slip or recording only the cash part), **wrong account of the same type**, **wrong account type**, **missing line**, **extra line**. Each key line can carry a "why" that is added to the feedback |
| Equation effect | One point per cell; flags answers that break A = L + E |
| Classification / choice | Per item; explains the wrong choice and why the right one is right |
| Numeric | Exact or with tolerance; recognizes known wrong values (e.g. subtracting dividends from net income) |

## Progress and mastery

- not started → learning → **practiced** (all lessons completed and every guided exercise ≥ 80%) → **mastered** (practiced and every case exercise ≥ 80%).
- Percent complete = lessons completed and best exercise scores, weighted equally.

## App database (`app.db`)

- **Desktop:** `ledgerlab-app.db` in the OS app-data folder, opened by the Rust core on a second connection (`handle: "app"`), so the open company file is never touched.
- **Browser preview:** sql.js, saved to `localStorage` after each write.
- **Tables (migration 1):** `profiles`, `lesson_status`, `attempts` (exercise, stage, content version, seed, full response, score, hints used, times).
- **Difference from the architecture plan:** the built-in lesson and exercise catalog lives in code (`@ledgerlab/content`), not in database tables. It is versioned with the app, and each attempt records the content version and seed, so it can be reproduced exactly. Instructor-authored exercises and assignments will be added to `app.db` in M12.

## Verification

| Check | Result |
|---|---|
| Content tests | Every exercise checked across **250 seeds**: valid structure, balanced journal keys using real chart accounts, A = L + E for equation items, Module 2 datasets balance with positive cash, the model answer earns full marks, an empty answer earns no full marks and gets explanations, deterministic per seed, varied across seeds |
| Grader tests | 13: every diagnosis path, wording of the explanations |
| App database tests | 5: profile, attempts and best scores, invalid scores rejected, lesson status, persistence across reopen |
| UI end-to-end (Playwright) | 7 new tests (18 in total, all passing twice in a row): module list; visualizer and lesson completion; worked-example steps; journal exercise diagnosed then corrected and recorded; classification saved across reload; negative amounts and equation explanations; hints only in guided practice. The tests rebuild the on-screen exercise version from the content package, so the app has no test-only hooks |
| Native smoke test (real binary, Linux) | Extended: after the company checks, opens Learn, completes a Module 3 exercise, and verifies the attempt was stored in `app.db` in the app-data folder. Passed 3 of 3 runs |

**Bugs found during review and fixed:**
- Feedback read "an equity account account".
- Classification feedback wording was awkward.
- The Module 2 generator could produce negative cash; common stock now absorbs the shortfall, and a test covers it.
- Two exercise IDs collided with lesson IDs.
- Case sets accidentally offered hints.
- One-line journal answers got no balance feedback.

## Not done yet / limitations

- **Chapter mapping:** the chapter numbers assume module n = chapter n, which I have not checked against the 18th edition's table of contents.
- **Progress on shared computers:** progress is per computer user. There is no login, so anyone using the same OS account shares the progress.
- **Content review:** I wrote the lesson text to be factually careful. It should still be reviewed by you as the course instructor before use with students, especially the framework terminology, so that it matches how your course presents it.
