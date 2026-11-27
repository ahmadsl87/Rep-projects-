# M1: Company files (SQLite) and seed charts of accounts

Packages: `packages/db` (`@ledgerlab/db`) and `packages/content` (`@ledgerlab/content`).

## Company file = one SQLite file

`CompanyFile.create(driver, …)` builds a new company in an empty database. `CompanyFile.open(driver)` opens an existing one and applies any pending migrations. All accounting rules come from `@ledgerlab/engine`. The engine validates every entry before anything is written.

| Operation | Behaviour |
|---|---|
| `post(draft)` | Validates, then runs **one transaction**: insert the header (as a draft), insert the lines, mark it posted with the next entry number, append an audit row. If any step fails, nothing is written and no entry number is used up |
| `saveDraft` / `postDraft` / `deleteDraft` | Drafts can be incomplete or unbalanced; they are checked only when posted |
| `void(id)` | Posts the exact reversal and marks the original `void`, in one transaction |
| `addAccount` / `updateAccount` | The whole chart is revalidated. An account with postings cannot change its subtype. An account cannot be deactivated while it has a balance |
| `addFiscalYear`, `closePeriod`, `reopenPeriod`, `lockPeriod` | Periods can be open, closed or locked. Overlapping years are rejected |
| `closeFiscalYear(id)` | Closing entries + every period closed + the fiscal year closed, in **one transaction** |
| `entries()`, `chart()`, `ledgerData()` | Feed the engine's report functions directly |
| `backupTo(path)` | `VACUUM INTO`: a single, consistent copy that is itself a normal company file |
| `auditLog()`, `verifyAuditChain()` | Read the audit trail and check that it has not been altered |

All writes go through one queue, so concurrent UI actions cannot produce duplicate entry numbers or fork the audit chain. The concurrency test fails if the queue is removed.

## Defense in depth: database triggers

Even raw SQL that bypasses the app cannot:

- post an unbalanced entry, a one-line entry, an entry in a closed period, or an entry whose date is outside its assigned period;
- post to an inactive or header account;
- insert an entry as already posted;
- edit or delete a posted entry or any of its lines (the only allowed change is posted → void, and it must name the reversal);
- reopen a locked period or a closed fiscal year, or change a used period's dates;
- change the type of an account that has postings, or delete such an account;
- update or delete audit records;
- add a second company to the file.

## Audit trail

Every change is appended with its timestamp, user, action and before/after JSON. Each record's SHA-256 hash covers its content and the previous record's hash. `inspectCompanyFile` recomputes the whole chain, so an edit made outside the app (after dropping the triggers with an external SQLite tool) is **detected**. As stated in the architecture document, detection is the limit: a local file cannot be made tamper-proof.

## Restore / import

`inspectCompanyFile(driver)` runs on a candidate file opened read-only. It reports problems in plain language for:

- a damaged file (`integrity_check`);
- a file that is not a company file;
- a file from a newer app version;
- broken references (`foreign_key_check`);
- unbalanced posted entries;
- gaps in entry numbers (entries removed);
- a broken audit chain.

The app replaces the live file only if `ok` is true. The file copy itself is a platform operation (Rust in the app, `fs` in tests).

## Drivers

| Driver | Where | Notes |
|---|---|---|
| `NodeSqliteDriver` (`@ledgerlab/db/node`) | tests, tooling | Node's built-in `node:sqlite` (Node ≥ 22.13), so the tests need no native modules. Node prints an "experimental" warning |
| `TauriDriver` | desktop app | Calls `db_query`, `db_run`, `db_batch`, `db_exec`, `db_close`. The Rust side (rusqlite) is written in M2; a contract test runs the full workflow through a JSON-serializing fake `invoke` |

## Seed charts of accounts (`@ledgerlab/content`)

Three original templates with stable account ids (`cash`, `accounts_receivable`, …), so exercises can refer to accounts by name in any company file:

- **service** (41 accounts)
- **merchandiser** (47 accounts; perpetual: inventory, sales returns and discounts, COGS, freight-out, sales tax)
- **corporation** (58 accounts; merchandiser + preferred stock, APIC, treasury stock, AOCI, bonds with discount and premium, dividends payable)

Periodic-system accounts (Purchases, Purchase Returns and Allowances, Purchase Discounts, Freight-in) will be added with the merchandising module (M5). They need a new *contra-COGS* subtype in the engine.

## Scope notes

- Only the core ledger tables are created now (migration 1). Documents, inventory, fixed assets, banking, bonds and equity tables arrive with their modules as further migrations, so no table exists before it is used and tested.
- `app.db` (users, progress, exercises) is part of M3 (learning framework).
- Backups are plain company files. A separate manifest file was dropped because the file describes itself (company row + schema version + audit chain).
