# LedgerLab

A desktop financial accounting learning app that works like small-business accounting software. Students learn by recording transactions in a working company file and watching the ledgers and statements update.

- Architecture and database schema: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Module notes: [`docs/modules/`](docs/modules/)

| Package | Purpose |
|---|---|
| `packages/engine` | Pure TypeScript accounting engine (journal, ledger, trial balances, statements, closing) |
| `packages/grader` | Auto-grading with plain-language explanations (journal entries, equation effects, classification, choices, numeric) |
| `packages/db` | SQLite company files: schema, migrations, atomic posting, triggers, audit chain, backup/inspect |
| `packages/content` | Original teaching content: charts of accounts, demo company, lessons and seeded exercises |
| `apps/desktop` | The app: React UI, Tauri/Rust core (`src-tauri`), browser preview, end-to-end tests |

## Status

| Step | Scope | State |
|---|---|---|
| M0 | Accounting engine core: journal → ledger → trial balance → statements → closing | Done |
| M1 | SQLite company files, migrations, atomic posting, audit log, backup/restore, seed charts of accounts | Done |
| M2 | Desktop shell (Tauri + React): sidebar, company open/create, journal, ledger, statements | Done |
| M3 | Learning framework: lessons, exercise runner, auto-grader, progress; content for Modules 1–3 | Done |
| M4 | Modules 4–5: adjusting-entries wizard, worksheet, closing flow; service practice set | Done |
| M5 | Module 6 merchandising + forms (invoice, bill, receipt, payment, returns) with "Show me the entry"; Customers/Vendors/Inventory | Done |
| M6 | Module 7 financial assets: bank reconciliation, petty cash, allowance method and aging, notes, securities | Done |
| M7 | Module 8 inventories: method comparison, LCNRV write-down, errors, turnover; demo company 2 (Summit Trail Outfitters) | Done |
| M8 | Module 9 plant and intangible assets: fixed-asset register, schedules, depreciation posting, disposals | Done |
| M9 | Module 10 liabilities (bonds, notes, payroll, contingencies) and Appendix A time value of money; Schedules calculators | Done |
| M10 | Modules 11–12 equity: stock issues, dividends and arrears, treasury stock, stock dividends and splits, EPS, retained earnings | Done |
| M11 | Modules 13–14: statement of cash flows (indirect and direct, from the journal) and ratio analysis dashboard | Done |
| M12 | Instructor mode (password, assignment packs, due dates, attempt limits, locked keys, custom problems, results CSV with check codes) and report export to Excel, PDF and CSV | Done |
| M13 | CI (GitHub Actions: tests on every push; release builds for macOS Apple Silicon and Intel, Windows, Linux), docs/BUILD.md with packaging and signing, native Linux rebuild and smoke test | Done (macOS/Windows builds not run here) |

## Development

Requirements: Node 22.13+ (the database tests use Node's built-in SQLite) and pnpm 10.

```sh
pnpm install
pnpm test                               # unit tests, all packages
pnpm typecheck
pnpm --filter @ledgerlab/desktop dev    # browser preview at http://localhost:5173
pnpm --filter @ledgerlab/desktop e2e    # end-to-end UI tests (Playwright)
cd apps/desktop && pnpm tauri dev       # desktop app (needs Rust + Tauri prerequisites)
cd apps/desktop/src-tauri && cargo test # Rust core tests
```

Desktop installers (`pnpm tauri build`) must be built on each target OS; full build, signing and packaging steps come with M13.

All companies, transactions and problems in this repository are original teaching material.
