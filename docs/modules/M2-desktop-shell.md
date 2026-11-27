# M2: Desktop shell (Tauri + React)

App: `apps/desktop`. Rust core: `apps/desktop/src-tauri`.

## What a student can do now

| Area | Features |
|---|---|
| Start | Create a company (service / merchandiser / corporation chart, fiscal-year start, USD or LBP); open a `.llco` file; open the demo company (Cedar Lane: January posted, the 7 adjusting entries waiting as drafts); recent files (desktop) |
| Company | Dashboard with the live accounting equation (Assets = Liabilities + Equity), cash, year-to-date net income, recent entries, the accounting-cycle checklist; chart of accounts (add/edit, classification explains normal balance, contra and temporary accounts); periods (close / reopen / lock), add the next fiscal year, **year-end close with a preview of the four closing entries**; audit trail with a one-click integrity check |
| Journal | Entry form with a keyboard-first account picker, live totals and difference, the entry's **effect on the accounting equation**, plain-language errors and teaching warnings, drafts; the general journal (credits indented) with filters and search; voiding by reversing entry |
| Ledger | Accounts with balances; ledger card with running balance and an abnormal-balance note; **T-account view** |
| Reports | Unadjusted / adjusted / post-closing trial balance; multi-step and single-step income statement; statement of retained earnings; classified balance sheet; Print / Save as PDF |
| Placeholders | Customers, Vendors, Inventory, Fixed Assets, Banking, Learn: each names the module that delivers it |
| Settings | Light / dark / system theme, negatives in parentheses, account numbers on or off (per computer) |

Keyboard: `Alt+1…0` sections · `Alt+N` new entry · `Ctrl/⌘+Enter` post · `Ctrl/⌘+S` save draft · `Alt+L` add line · `Enter` on the last amount adds a line · `?` lists the shortcuts. Shortcuts use physical key codes, so they also work with an Arabic keyboard layout.

## Architecture

- **Two platforms, one UI.**
  - *Desktop* (Tauri): company files on disk, opened by rusqlite in the Rust core, with native open/save dialogs.
  - *Browser preview*: the same UI runs on sql.js (SQLite compiled to WebAssembly) in memory; "Back up" downloads a `.llco`. It is used for development and the automated UI tests.
  - Each platform is loaded on demand, so the desktop app never runs sql.js and the browser never calls Tauri.
- **Opening a file** always runs the M1 inspection first (read-only on desktop). A damaged, tampered or newer-version file is refused, with the reasons listed.
- **Live updates:** every write invalidates the company's cached queries (TanStack Query), so the ledger, trial balance, statements and dashboard re-render right after posting.
- **Rust core** (`src-tauri/src/db.rs`): `db_open`, `db_close`, `db_query`, `db_run`, `db_batch` (one `BEGIN IMMEDIATE … COMMIT`), `db_exec`. Trigger codes such as `JE_IMMUTABLE` are returned verbatim. Integers outside JavaScript's safe range are refused rather than rounded.
- **RTL-ready:** i18next with `en.json`, CSS logical properties only, and `dir` set from the language.
- **Offline:** no web fonts, icons or CDNs. Everything is bundled. Content Security Policy: `default-src 'self'`.

## Verification

| Check | Result |
|---|---|
| Rust unit tests (`cargo test`) | 6 passed: value round-trips, safe-integer refusal, atomic batch, trigger codes verbatim, malformed parameters, create/backup/read-only |
| UI end-to-end tests (Playwright, Chromium, browser preview) | 11 tests, run 3× each with no failures: full cycle (create → post → TB → balance sheet), demo adjustments → statements (hand-computed figures) → year-end close → post-closing TB $34,450 → audit verified; unbalanced-entry explanation; adjusting-entry warning; void; drafts; keyboard; settings; chart of accounts |
| **Native smoke test** (`scripts/native-smoke.mjs`) | Drives the real release binary (Tauri + WebKitGTK + rusqlite) over WebDriver on Linux. It opens a company file, checks the adjusted TB ($39,940), posts an entry and checks cash ($15,800). The written file then passes inspection (entry #20 present, 22 audit records, chain intact). Passed 5 of 5 runs |
| Linux package | `pnpm tauri build --bundles deb` → `LedgerLab_0.1.0_amd64.deb`, 4.9 MB |

**Bug found by the native test and fixed:** amount fields selected their text one frame after focus, so digits typed immediately after focusing could be lost. Selection is now synchronous, and a regression test covers it.

## Not verified here

- **macOS (WKWebView) and Windows (WebView2)** builds and rendering. This environment is Linux only. They are built in CI in M13, and I recommend a manual check on each OS.
- Native **file dialogs** (create / open / back up on desktop) cannot be automated. The code path behind them is the same `db_open` + `CompanyFile` path the smoke test covers.
- Printing to PDF uses the system print dialog (`window.print()`). Generated PDF/Excel exports are planned for M12.

## Known limitations

- The browser preview keeps data only in the tab until it is downloaded (a banner says so).
- The production bundle includes the 0.7 MB sql.js WebAssembly file, although the desktop app never loads it. It can be excluded from desktop builds later.
