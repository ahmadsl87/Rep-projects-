# LedgerLab — Architecture Proposal (v0.1, for approval)

Working name: **LedgerLab**, a desktop financial accounting learning app that works like small-business accounting software. The name can be changed.

This document covers deliverable 1 (architecture and database schema). It also proposes the folder structure and the build order. **No application code has been written yet.** Each module will be built only after you approve it.

Items marked **[Decision]** need your input. Items marked **[Unverified]** are things I have not confirmed and will check during implementation.

---

## 1. Goals and constraints

| Requirement | How the design meets it |
|---|---|
| macOS (.dmg, Intel + Apple Silicon) and Windows (.exe/.msi) | Tauri 2. Universal macOS binary (`universal-apple-darwin`); NSIS `.exe` and WiX `.msi` on Windows |
| Fully offline | No network calls. All content (lessons, exercises, seed data) ships inside the app |
| Local SQLite, backup/restore | Each company is its own SQLite file (like a QuickBooks company file). Backup = consistent copy of that file plus a manifest |
| Learn by doing | The same posting engine runs the "real" software and the exercises. Exercises are company files with goals attached |
| Original content only | All companies, transactions, explanations and problems are written from scratch. Nothing is taken from the textbook |
| Arabic (RTL) later | i18next, CSS logical properties only (`margin-inline-start`, never `margin-left`), `dir` attribute on the root, `Intl` for numbers and dates |

---

## 2. Technology stack

| Layer | Choice | Reason |
|---|---|---|
| Shell | **Tauri 2** (Rust) | Installers are roughly 5–15 MB, compared with 80 MB+ for Electron. Uses the OS webview (WebView2 on Windows, WKWebView on macOS) |
| UI | React 18 + TypeScript + Vite | Requested; mature ecosystem |
| State and data fetching | TanStack Query (server-style cache over the DB) + Zustand (UI state) | Posting an entry invalidates the affected queries, so ledgers and statements refresh at once |
| Tables | TanStack Table | Ledger and register grids with keyboard navigation |
| Forms | React Hook Form + Zod | The same Zod schemas validate in the UI and in the engine |
| Styling | CSS variables for theming, CSS Modules, logical properties | Light/dark mode and RTL-ready |
| Charts | Recharts | Dashboard, accounting-equation visualizer, ratio trends |
| Accounting engine | **Pure TypeScript package** (no UI, no DB) | Fully unit-testable in Node. The grader reuses it to check student work |
| Decimal maths | Integer minor units for stored money; `decimal.js` for interest, amortization and averages | Avoids floating-point drift |
| Database | SQLite through **rusqlite (bundled)** behind a few custom Tauri commands | See §2.1 |
| PDF export | pdfmake (generated in JS) | Same output on both operating systems; does not depend on webview print support |
| Excel export | ExcelJS (MIT) | Real `.xlsx` files with number formats |
| Tests | Vitest (engine, grader, DB through Node's built-in `node:sqlite`), Playwright (UI end-to-end in a browser preview backed by sql.js), WebDriver smoke test of the real binary on Linux, `cargo test` (Rust commands) | `node:sqlite` replaced better-sqlite3 in M1: no native build step |
| Packaging and CI | `tauri build`, GitHub Actions matrix (macos-latest, windows-latest) with `tauri-action` | |

### 2.1 Why custom Rust SQLite commands instead of `tauri-plugin-sql`

Posting a journal entry must be atomic: header, lines, document status and audit log all succeed or none do. The official SQL plugin runs on a connection pool, and I believe multi-statement transactions run from JavaScript are not guaranteed to stay on one connection **[Unverified; I will test this before relying on either option]**. To avoid the problem, the Rust side exposes a small, typed surface:

- `db_open(path)` / `db_close()` / `db_create(path, template)`
- `db_query(sql, params)` → rows; `db_run(sql, params)`; `db_exec(script)` (migrations)
- `db_batch(statements[])` → runs a batch inside a single `BEGIN IMMEDIATE … COMMIT` on one connection
- Backup uses SQLite `VACUUM INTO`, so the copy is consistent even while the file is open (chosen in M1 because it works the same in Node and Rust)
- `company_restore(src)` validates the schema version and integrity (`PRAGMA integrity_check`) before replacing anything
- `hash_password` / `verify_password` (Argon2id), and `encrypt_blob` / `decrypt_blob` (AES-256-GCM) for instructor keys

The TypeScript DB layer talks to an interface (`SqlDriver`). It has two implementations: Tauri IPC in the app, and Node's built-in `node:sqlite` in tests. All schema and repository logic is therefore tested in Node without launching the app.

---

## 3. High-level architecture

```
┌──────────────────────────── Tauri window (WebView) ────────────────────────────┐
│  React UI                                                                      │
│  ├─ Shell: sidebar (Company, Journal, Ledger, Customers, Vendors, Inventory,   │
│  │         Fixed Assets, Banking, Reports, Learn), command palette, shortcuts  │
│  ├─ Forms: Invoice, Bill, Receipt, Payment, Payroll, Journal Entry             │
│  │         └─ "Show me the entry" panel: live preview of the generated JE      │
│  ├─ Reports: statements, ledgers, TBs, aging, valuation, schedules             │
│  └─ Learn: lessons, worked examples, guided practice, cases, progress          │
│                     │ uses                                                     │
│  ┌──────────────────▼──────────────────┐   ┌──────────────────────────────┐   │
│  │ @ledgerlab/engine (pure TS)         │◄──┤ @ledgerlab/grader (pure TS)   │   │
│  │ money, posting rules, ledger, TB,   │   │ compares student entries and │   │
│  │ statements, closing, adjustments,   │   │ values to answer keys and    │   │
│  │ depreciation, inventory costing,    │   │ explains each mistake        │   │
│  │ bonds, TVM, cash flow, ratios...    │   └──────────────────────────────┘   │
│  └──────────────────┬──────────────────┘                                      │
│  ┌──────────────────▼──────────────────┐   ┌──────────────────────────────┐   │
│  │ @ledgerlab/db (repositories,        │   │ @ledgerlab/content           │   │
│  │ migrations, SqlDriver interface)    │   │ lessons (MDX), exercises,    │   │
│  └──────────────────┬──────────────────┘   │ seed COA, demo companies     │   │
└─────────────────────┼──────────────────────┴──────────────────────────────┴───┘
                      │ IPC (invoke)
┌─────────────────────▼─────────────────────────────────────────────────────────┐
│ Rust core: rusqlite (bundled SQLite), file dialogs, backup/restore,           │
│ Argon2id, AES-GCM, app data paths                                             │
└───────────────┬───────────────────────────────────────┬───────────────────────┘
          app.db (profile)                     *.llco company files (one per company)
```

### 3.1 Core engine rules

1. **The journal is the single source of truth.** Ledgers, trial balances and statements are *derived* by querying `journal_lines`; they are never stored. This guarantees "post it and watch the statements update" and means reports cannot drift out of sync with the journal.
2. **Posted entries are immutable.** You correct a mistake by voiding it, which creates an automatic reversing entry, or by posting a correcting entry. That is how real systems behave, and it teaches the audit trail.
3. **Forms are translated into entries by posting rules.** Each document type has a pure function `toJournalEntry(document, settings) → DraftEntry`. The "Show me the entry" panel calls the same function the poster uses, so the preview is exactly what will be posted.
4. **Validation runs in three layers**, from hard errors to soft warnings:
   - *Blocking errors*: debits ≠ credits; fewer than 2 lines; a zero or negative line amount; an inactive account; a date in a closed period; a header-only (summary) account used.
   - *Warnings* (posting is allowed, but the user sees a plain-language explanation): for example, "You credited Cash for a sale. Cash normally increases with a debit when money comes in." Other warnings cover a revenue account debited outside closing or returns, an expense credited, a contra account used on the wrong side, or dividends charged to an expense.
   - *Teaching hints* (Learn mode only): linked back to the relevant lesson.
5. **Money** is stored as `INTEGER` minor units (cents for USD). For LBP the minor unit is configurable (default 0 decimals, because LBP is used without fractions in practice). JavaScript integers are exact up to 2⁵³ ≈ 9×10¹⁵, which is about 9 quadrillion LBP. That leaves ample headroom, and the engine asserts the limit. Rounding is half-up by default, with banker's rounding as a setting. Amortization schedules place any rounding residue in the final period so the schedule ties out exactly.

### 3.2 Posting pipeline

```
Form / manual JE ─► Draft (editable, stored with status 'draft')
                  ─► validate() → errors[] / warnings[]
                  ─► post(): in ONE db_batch
                        • assign entry_no (gap-free sequence per company)
                        • insert journal_entry + journal_lines (status 'posted')
                        • update the source document (status, je_id)
                        • subledger side effects (inventory layers, A/R open items, asset register)
                        • insert an audit_log row
                  ─► invalidate queries → ledger, TB and statements re-render
```

### 3.3 Derived reports (engine functions)

| Function | Output |
|---|---|
| `generalLedger(accountIds, range)` | Lines with a running balance in the account's normal-balance direction; the same data drives the T-account view |
| `trialBalance(asOf, kind)` | `unadjusted` (excludes adjusting/closing), `adjusted` (excludes closing), `post-closing` |
| `incomeStatement(range, format)` | Single-step or multi-step (gross profit, operating income, other items, income from continuing operations, discontinued operations, net income, EPS) |
| `retainedEarningsStatement(range)` | Beginning RE, prior-period adjustments, net income, dividends, ending RE |
| `balanceSheet(asOf, classified)` | Current/non-current; contra accounts shown net; AOCI and treasury stock in equity |
| `cashFlows(range, method)` | Indirect (from balance changes tagged by `cash_flow_tag`) and direct (from analysis of the counter-accounts on cash lines), plus a reconciliation of the two |
| `comprehensiveIncome(range)` | Net income + OCI items |
| `worksheet(period)` | 10-column worksheet: TB, adjustments, adjusted TB, income statement, balance sheet |
| `closingEntries(fiscalYear)` | Generated entries: revenues/expenses → Income Summary → RE; Dividends → RE |
| `ratios(asOf, prior)` | Liquidity, profitability, solvency, turnover; horizontal/vertical analysis |

---

## 4. Database design

There are two kinds of SQLite file:

- **`app.db`** (one per installation, in the OS app-data folder): users, settings, learning progress, the exercise catalog, instructor data.
- **`*.llco` company files** (one per company, saved wherever the user chooses): all accounting data. Opening, closing, copying and e-mailing a company works like a real accounting package.

Both use `PRAGMA foreign_keys = ON`, `journal_mode = WAL` while open, and a `schema_migrations` table. Money columns end in `_minor` (integer minor units). IDs are `TEXT` UUIDv7: time-ordered and safe to merge if an instructor imports student files.

### 4.1 Company file (`*.llco`)

```sql
-- ── Company & periods ──────────────────────────────────────────────
CREATE TABLE company (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, legal_form TEXT NOT NULL
    CHECK (legal_form IN ('sole_prop','partnership','corporation','llc')),
  industry TEXT CHECK (industry IN ('service','merchandising','manufacturing')),
  currency TEXT NOT NULL DEFAULT 'USD', minor_units INTEGER NOT NULL DEFAULT 2,
  inventory_system TEXT NOT NULL DEFAULT 'perpetual' CHECK (inventory_system IN ('perpetual','periodic')),
  inventory_method TEXT NOT NULL DEFAULT 'fifo' CHECK (inventory_method IN ('specific','fifo','lifo','wavg')),
  framework TEXT NOT NULL DEFAULT 'us_gaap' CHECK (framework IN ('us_gaap','ifrs')),
  fiscal_year_start_month INTEGER NOT NULL DEFAULT 1,
  is_exercise INTEGER NOT NULL DEFAULT 0,      -- 1 = created by an exercise/practice set
  exercise_ref TEXT,                           -- link to app.db exercise id
  created_at TEXT NOT NULL, schema_version INTEGER NOT NULL
);

CREATE TABLE fiscal_years (
  id TEXT PRIMARY KEY, label TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed'))
);
CREATE TABLE periods (
  id TEXT PRIMARY KEY, fiscal_year_id TEXT NOT NULL REFERENCES fiscal_years(id),
  period_no INTEGER NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','locked')),
  closed_at TEXT, closed_by TEXT, UNIQUE (fiscal_year_id, period_no)
);

-- ── Chart of accounts ──────────────────────────────────────────────
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,                  -- e.g. '1010'
  name TEXT NOT NULL,
  name_ar TEXT,                               -- future Arabic label
  type TEXT NOT NULL CHECK (type IN ('asset','liability','equity','revenue','expense')),
  subtype TEXT NOT NULL,                      -- see §4.3 (current_asset, ppe, contra_asset, ...)
  normal_balance TEXT NOT NULL CHECK (normal_balance IN ('debit','credit')),
  is_contra INTEGER NOT NULL DEFAULT 0,
  contra_of_id TEXT REFERENCES accounts(id), -- account it is presented against (added in M0)
  parent_id TEXT REFERENCES accounts(id),
  is_header INTEGER NOT NULL DEFAULT 0,       -- summary account; cannot be posted to
  cash_flow_tag TEXT CHECK (cash_flow_tag IN
     ('cash','operating','investing','financing','noncash')),
  statement_line TEXT,                        -- maps to a line on the statements
  is_temporary INTEGER NOT NULL DEFAULT 0,    -- closed at year end (rev, exp, dividends, income summary)
  is_oci INTEGER NOT NULL DEFAULT 0,          -- other comprehensive income item
  system_role TEXT UNIQUE,                    -- 'retained_earnings','income_summary','ar_control',...
  is_active INTEGER NOT NULL DEFAULT 1,
  description TEXT                            -- plain-language help shown in pickers
);

-- ── Journal (source of truth) ──────────────────────────────────────
CREATE TABLE journal_entries (
  id TEXT PRIMARY KEY,
  entry_no INTEGER UNIQUE,                    -- assigned at posting (gap-free)
  entry_date TEXT NOT NULL,
  period_id TEXT NOT NULL REFERENCES periods(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN
     ('standard','adjusting','closing','reversing','opening','correcting')),
  source TEXT NOT NULL CHECK (source IN
     ('manual','invoice','bill','receipt','payment','payroll','inventory',
      'depreciation','bank','system','exercise')),
  source_doc_id TEXT,                         -- documents.id when from a form
  memo TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','void')),
  reverses_entry_id TEXT REFERENCES journal_entries(id),
  auto_reverse_date TEXT,                     -- for reversing accruals
  posted_at TEXT, posted_by TEXT, created_at TEXT NOT NULL
);
CREATE TABLE journal_lines (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  debit_minor INTEGER NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
  credit_minor INTEGER NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
  contact_id TEXT REFERENCES contacts(id),    -- subledger link (A/R, A/P)
  item_id TEXT REFERENCES items(id),
  asset_id TEXT REFERENCES fixed_assets(id),
  memo TEXT,
  CHECK ((debit_minor = 0) <> (credit_minor = 0)),  -- exactly one side per line
  UNIQUE (entry_id, line_no)
);
CREATE INDEX ix_lines_account ON journal_lines(account_id);
-- Balance is enforced in the engine + a trigger that rejects status→'posted'
-- when SUM(debit) <> SUM(credit) or the period is not open.

-- ── Contacts & documents (forms) ───────────────────────────────────
CREATE TABLE contacts (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('customer','vendor','employee')),
  name TEXT NOT NULL, email TEXT, phone TEXT, address TEXT,
  terms_code TEXT,                            -- e.g. '2/10, n/30'
  default_account_id TEXT REFERENCES accounts(id), is_active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE payment_terms (
  code TEXT PRIMARY KEY, discount_pct REAL NOT NULL DEFAULT 0,
  discount_days INTEGER NOT NULL DEFAULT 0, net_days INTEGER NOT NULL
);
CREATE TABLE documents (
  id TEXT PRIMARY KEY,
  doc_type TEXT NOT NULL CHECK (doc_type IN
     ('invoice','credit_memo','receipt','bill','vendor_credit','payment',
      'payroll_run','cash_sale','deposit','check')),
  doc_no TEXT NOT NULL, doc_date TEXT NOT NULL, due_date TEXT,
  contact_id TEXT REFERENCES contacts(id),
  terms_code TEXT REFERENCES payment_terms(code),
  freight_terms TEXT CHECK (freight_terms IN ('fob_shipping','fob_destination')),
  freight_minor INTEGER NOT NULL DEFAULT 0,
  total_minor INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'draft'
     CHECK (status IN ('draft','posted','partially_paid','paid','void')),
  je_id TEXT REFERENCES journal_entries(id), memo TEXT,
  UNIQUE (doc_type, doc_no)
);
CREATE TABLE document_lines (
  id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL, item_id TEXT REFERENCES items(id), account_id TEXT REFERENCES accounts(id),
  description TEXT, qty REAL, unit_price_minor INTEGER, amount_minor INTEGER NOT NULL
);
CREATE TABLE applications (                   -- receipt/payment applied to invoices/bills
  id TEXT PRIMARY KEY, payment_doc_id TEXT NOT NULL REFERENCES documents(id),
  target_doc_id TEXT NOT NULL REFERENCES documents(id),
  amount_minor INTEGER NOT NULL, discount_minor INTEGER NOT NULL DEFAULT 0
);

-- ── Receivables extras ─────────────────────────────────────────────
CREATE TABLE allowance_estimates (           -- % of sales or aging-based estimates
  id TEXT PRIMARY KEY, as_of TEXT NOT NULL, method TEXT NOT NULL CHECK (method IN ('pct_sales','aging')),
  inputs_json TEXT NOT NULL, required_balance_minor INTEGER, je_id TEXT REFERENCES journal_entries(id)
);
CREATE TABLE notes (                          -- notes receivable and notes payable
  id TEXT PRIMARY KEY, direction TEXT NOT NULL CHECK (direction IN ('receivable','payable')),
  contact_id TEXT REFERENCES contacts(id), face_minor INTEGER NOT NULL,
  annual_rate REAL NOT NULL, issue_date TEXT NOT NULL, maturity_date TEXT NOT NULL,
  day_count TEXT NOT NULL DEFAULT '30/360' CHECK (day_count IN ('30/360','actual/365','actual/360')),
  status TEXT NOT NULL DEFAULT 'outstanding' CHECK (status IN ('outstanding','honored','dishonored','paid'))
);

-- ── Inventory ──────────────────────────────────────────────────────
CREATE TABLE items (
  id TEXT PRIMARY KEY, sku TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('inventory','service','non_inventory')),
  sales_price_minor INTEGER, inventory_account_id TEXT REFERENCES accounts(id),
  cogs_account_id TEXT REFERENCES accounts(id), revenue_account_id TEXT REFERENCES accounts(id)
);
CREATE TABLE inventory_movements (           -- every in/out, in date order
  id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id), move_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('purchase','sale','purchase_return','sales_return',
                                     'adjustment','count','lcnrv_writedown')),
  qty REAL NOT NULL, unit_cost_minor INTEGER,  -- cost for inbound; computed for outbound
  total_cost_minor INTEGER, document_id TEXT REFERENCES documents(id),
  je_id TEXT REFERENCES journal_entries(id), specific_lot_id TEXT
);
CREATE TABLE inventory_layers (               -- cost layers (FIFO/LIFO/specific ID)
  id TEXT PRIMARY KEY, item_id TEXT NOT NULL REFERENCES items(id),
  source_movement_id TEXT NOT NULL REFERENCES inventory_movements(id),
  layer_date TEXT NOT NULL, qty_in REAL NOT NULL, qty_remaining REAL NOT NULL,
  unit_cost_minor INTEGER NOT NULL
);
-- Layers are a rebuildable cache: the engine can recompute them from movements
-- (needed for "what if we used LIFO?" comparison views and for back-dated entries).

-- ── Fixed assets & intangibles ─────────────────────────────────────
CREATE TABLE fixed_assets (
  id TEXT PRIMARY KEY, tag TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('land','land_improvement','building','equipment',
                                             'vehicle','furniture','intangible_finite','intangible_indefinite','goodwill')),
  acquired_date TEXT NOT NULL, in_service_date TEXT NOT NULL,
  cost_minor INTEGER NOT NULL,                -- capitalized cost (price + all costs to get ready)
  cost_breakdown_json TEXT,                   -- teaching: what was capitalized vs expensed
  salvage_minor INTEGER NOT NULL DEFAULT 0, useful_life_months INTEGER,
  method TEXT CHECK (method IN ('none','straight_line','units_of_output','declining_balance')),
  db_rate_multiplier REAL,                    -- 2.0 = double-declining
  total_units REAL, convention TEXT NOT NULL DEFAULT 'monthly' CHECK (convention IN ('monthly','half_year','full_first_year')),
  asset_account_id TEXT NOT NULL REFERENCES accounts(id),
  accum_account_id TEXT REFERENCES accounts(id), expense_account_id TEXT REFERENCES accounts(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disposed','impaired')),
  disposed_date TEXT, disposal_proceeds_minor INTEGER
);
CREATE TABLE asset_usage (                    -- units-of-output actuals
  id TEXT PRIMARY KEY, asset_id TEXT NOT NULL REFERENCES fixed_assets(id),
  period_id TEXT NOT NULL REFERENCES periods(id), units REAL NOT NULL
);
CREATE TABLE asset_events (                   -- depreciation runs, impairments, revisions, disposals
  id TEXT PRIMARY KEY, asset_id TEXT NOT NULL REFERENCES fixed_assets(id),
  event_date TEXT NOT NULL, kind TEXT NOT NULL CHECK (kind IN
     ('depreciation','amortization','impairment','estimate_revision','disposal','betterment')),
  amount_minor INTEGER NOT NULL, details_json TEXT, je_id TEXT REFERENCES journal_entries(id)
);

-- ── Banking ────────────────────────────────────────────────────────
CREATE TABLE bank_statements (
  id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES accounts(id),
  statement_date TEXT NOT NULL, opening_minor INTEGER NOT NULL, closing_minor INTEGER NOT NULL
);
CREATE TABLE bank_statement_lines (
  id TEXT PRIMARY KEY, statement_id TEXT NOT NULL REFERENCES bank_statements(id),
  line_date TEXT NOT NULL, description TEXT, amount_minor INTEGER NOT NULL,  -- +deposit / −withdrawal
  kind TEXT CHECK (kind IN ('deposit','check','fee','interest','nsf','collection','other')),
  matched_line_id TEXT REFERENCES journal_lines(id)
);
CREATE TABLE reconciliations (
  id TEXT PRIMARY KEY, statement_id TEXT NOT NULL REFERENCES bank_statements(id),
  status TEXT NOT NULL CHECK (status IN ('in_progress','completed')),
  adjusted_bank_minor INTEGER, adjusted_book_minor INTEGER, completed_at TEXT
);
CREATE TABLE petty_cash_vouchers (
  id TEXT PRIMARY KEY, fund_account_id TEXT NOT NULL REFERENCES accounts(id),
  voucher_date TEXT NOT NULL, expense_account_id TEXT NOT NULL REFERENCES accounts(id),
  amount_minor INTEGER NOT NULL, replenished_je_id TEXT REFERENCES journal_entries(id)
);

-- ── Investments ────────────────────────────────────────────────────
CREATE TABLE securities (
  id TEXT PRIMARY KEY, name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('equity','debt')),
  classification TEXT NOT NULL CHECK (classification IN ('trading','afs','htm','equity_fvni')),
  qty REAL NOT NULL, cost_minor INTEGER NOT NULL, carrying_minor INTEGER NOT NULL
);
CREATE TABLE security_valuations (
  id TEXT PRIMARY KEY, security_id TEXT NOT NULL REFERENCES securities(id), as_of TEXT NOT NULL,
  fair_value_minor INTEGER NOT NULL, je_id TEXT REFERENCES journal_entries(id)
);

-- ── Long-term liabilities ──────────────────────────────────────────
CREATE TABLE bonds (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, face_minor INTEGER NOT NULL,
  stated_rate REAL NOT NULL, market_rate REAL NOT NULL, issue_date TEXT NOT NULL,
  term_years INTEGER NOT NULL, payments_per_year INTEGER NOT NULL DEFAULT 2,
  issue_price_minor INTEGER NOT NULL,         -- computed from TVM; overridable
  amortization TEXT NOT NULL DEFAULT 'effective' CHECK (amortization IN ('effective','straight_line')),
  status TEXT NOT NULL DEFAULT 'outstanding'
);
CREATE TABLE bond_schedule (                  -- generated; regenerable
  bond_id TEXT NOT NULL REFERENCES bonds(id), period_no INTEGER NOT NULL, pay_date TEXT NOT NULL,
  cash_minor INTEGER NOT NULL, interest_expense_minor INTEGER NOT NULL,
  amortization_minor INTEGER NOT NULL, carrying_minor INTEGER NOT NULL,
  je_id TEXT REFERENCES journal_entries(id), PRIMARY KEY (bond_id, period_no)
);
CREATE TABLE payroll_runs (                   -- header; detail in document_lines + payroll_lines
  id TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
  period_start TEXT NOT NULL, period_end TEXT NOT NULL, pay_date TEXT NOT NULL
);
CREATE TABLE payroll_lines (
  id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES payroll_runs(id),
  employee_id TEXT NOT NULL REFERENCES contacts(id), gross_minor INTEGER NOT NULL,
  withholdings_json TEXT NOT NULL,            -- teaching rates, configurable, NOT real tax tables
  employer_taxes_json TEXT NOT NULL, net_minor INTEGER NOT NULL
);
CREATE TABLE contingencies (                  -- disclosure-only and accrued items
  id TEXT PRIMARY KEY, description TEXT NOT NULL,
  likelihood TEXT NOT NULL CHECK (likelihood IN ('probable','reasonably_possible','remote')),
  estimable INTEGER NOT NULL, amount_minor INTEGER, je_id TEXT REFERENCES journal_entries(id)
);

-- ── Equity ─────────────────────────────────────────────────────────
CREATE TABLE stock_classes (
  id TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('common','preferred')),
  name TEXT NOT NULL, par_minor INTEGER, is_no_par INTEGER NOT NULL DEFAULT 0, stated_minor INTEGER,
  authorized INTEGER NOT NULL, dividend_rate REAL, cumulative INTEGER, participating INTEGER
);
CREATE TABLE equity_events (
  id TEXT PRIMARY KEY, stock_class_id TEXT REFERENCES stock_classes(id), event_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('issue','treasury_buy','treasury_reissue','treasury_retire',
     'cash_dividend_declare','cash_dividend_pay','stock_dividend','split','prior_period_adj')),
  shares INTEGER, price_minor INTEGER, ratio TEXT, details_json TEXT,
  je_id TEXT REFERENCES journal_entries(id)
);
-- Shares issued/outstanding and weighted-average shares (for EPS) are derived from equity_events.

CREATE TABLE discontinued_ops (               -- segment tagging for income-statement presentation
  id TEXT PRIMARY KEY, name TEXT NOT NULL, disposal_date TEXT, tax_rate REAL
);
-- journal_lines may reference it via a nullable segment_id column (added in module 12).

-- ── Audit & meta ───────────────────────────────────────────────────
CREATE TABLE audit_log (                      -- append-only; triggers block UPDATE/DELETE
  seq INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, user_name TEXT NOT NULL,
  action TEXT NOT NULL,                       -- 'post','void','period_close','account_edit',...
  entity TEXT NOT NULL, entity_id TEXT, before_json TEXT, after_json TEXT,
  prev_hash TEXT, hash TEXT NOT NULL          -- SHA-256 chain: tampering is detectable, not preventable
);
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
```

### 4.2 Application database (`app.db`)

> **As built (M3):** migration 1 creates `profiles`, `lesson_status` and `attempts`. The built-in lesson and exercise catalog lives in `@ledgerlab/content` (code, versioned with the app) instead of the `modules`/`lessons`/`exercises` tables below; those tables, plus courses and assignments, arrive with instructor mode (M12). See `docs/modules/M3-learning-framework.md`.

```sql
CREATE TABLE users (
  id TEXT PRIMARY KEY, display_name TEXT NOT NULL, student_id TEXT,
  role TEXT NOT NULL CHECK (role IN ('student','instructor')),
  password_hash TEXT,                         -- Argon2id; required for instructor
  created_at TEXT NOT NULL
);
CREATE TABLE app_settings (                   -- per user: theme, locale, currency format, shortcuts
  user_id TEXT NOT NULL REFERENCES users(id), key TEXT NOT NULL, value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE TABLE recent_companies (user_id TEXT, path TEXT, opened_at TEXT, PRIMARY KEY (user_id, path));

-- ── Learning catalog ───────────────────────────────────────────────
CREATE TABLE modules (
  id TEXT PRIMARY KEY, number INTEGER NOT NULL, title TEXT NOT NULL,
  chapter_ref TEXT NOT NULL, sort_order INTEGER NOT NULL
);
CREATE TABLE lessons (
  id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id),
  kind TEXT NOT NULL CHECK (kind IN ('concept','worked_example','guided','case')),
  title TEXT NOT NULL, content_ref TEXT NOT NULL, sort_order INTEGER NOT NULL
);
CREATE TABLE exercises (
  id TEXT PRIMARY KEY, module_id TEXT NOT NULL REFERENCES modules(id),
  lesson_id TEXT REFERENCES lessons(id),
  kind TEXT NOT NULL CHECK (kind IN ('journal_entry','multi_entry','numeric','classify',
                                     'statement','reconciliation','schedule','practice_set')),
  title TEXT NOT NULL, prompt_md TEXT NOT NULL,
  generator TEXT,                             -- name of a parameter generator (randomized numbers)
  params_schema_json TEXT,
  company_template TEXT,                      -- starting company file template id
  hints_json TEXT,                            -- step hints for guided practice
  answer_key_enc BLOB,                        -- encrypted answer key for instructor-authored items
  answer_key_builtin TEXT,                    -- built-in items: id of a solver function in content pkg
  points REAL NOT NULL DEFAULT 1, max_attempts INTEGER, author TEXT NOT NULL DEFAULT 'builtin',
  version INTEGER NOT NULL DEFAULT 1
);

-- ── Instructor ─────────────────────────────────────────────────────
CREATE TABLE courses (id TEXT PRIMARY KEY, name TEXT NOT NULL, term TEXT, instructor_id TEXT REFERENCES users(id));
CREATE TABLE assignments (
  id TEXT PRIMARY KEY, course_id TEXT NOT NULL REFERENCES courses(id), title TEXT NOT NULL,
  exercise_ids_json TEXT NOT NULL, open_at TEXT, due_at TEXT, late_policy TEXT,
  seed INTEGER                                -- shared seed or per-student seeds
);

-- ── Attempts & progress ────────────────────────────────────────────
CREATE TABLE attempts (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  exercise_id TEXT NOT NULL REFERENCES exercises(id), assignment_id TEXT REFERENCES assignments(id),
  params_seed INTEGER NOT NULL, submitted_json TEXT NOT NULL,
  score REAL NOT NULL, max_score REAL NOT NULL, feedback_json TEXT NOT NULL,
  started_at TEXT NOT NULL, submitted_at TEXT NOT NULL, is_late INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE progress (                       -- rollup for the tracker
  user_id TEXT NOT NULL REFERENCES users(id), module_id TEXT NOT NULL REFERENCES modules(id),
  lessons_done INTEGER NOT NULL DEFAULT 0, exercises_done INTEGER NOT NULL DEFAULT 0,
  best_score_pct REAL, mastery TEXT CHECK (mastery IN ('not_started','learning','practiced','mastered')),
  updated_at TEXT NOT NULL, PRIMARY KEY (user_id, module_id)
);
```

### 4.3 Account subtypes (drive statement layout and warnings)

`asset`: `cash`, `current_receivable`, `inventory`, `prepaid`, `short_term_investment`, `other_current_asset`, `long_term_investment`, `ppe`, `contra_asset` (accumulated depreciation, allowance), `intangible`, `other_asset`
`liability`: `current_liability`, `unearned_revenue`, `payroll_liability`, `long_term_liability`, `contra_liability` (bond discount)
`equity`: `paid_in_capital`, `apic`, `retained_earnings`, `treasury_stock` (contra), `aoci`, `dividends` (temporary), `income_summary` (temporary)
`revenue`: `operating_revenue`, `contra_revenue` (sales returns/discounts), `other_income`, `gain`
`expense`: `cogs`, `operating_expense`, `other_expense`, `loss`, `income_tax`

---

## 5. Learning layer design

### 5.1 Exercise model

Each exercise has: a **prompt**, an optional **starting company file**, a **parameter generator** (seeded random values so each student gets different numbers while one solution procedure still applies), and an **answer key** (either a built-in solver function or an instructor-authored static key).

### 5.2 Grader (`@ledgerlab/grader`)

For journal-entry answers the grader normalizes both sides into sets of `(account, side, amount)`. Lines on the same account and side are merged, so line order does not matter. Each difference is classified, and each class has a specific explanation:

| Detected issue | Example feedback |
|---|---|
| Unbalanced | "Debits total $1,200 and credits total $1,000. Every entry must balance." |
| Sides reversed | "You debited Unearned Revenue. Receiving cash in advance *creates* an obligation, so that liability increases with a credit." |
| Right category, wrong account | "You used Accounts Receivable, but the customer paid in advance. Nothing is owed to us yet." |
| Wrong account type | "Supplies Expense is an expense. Unused supplies at month end are still an asset." |
| Wrong amount | Checks for common mistakes: full year instead of the elapsed months, gross instead of net of discount, wrong day count. It names the mistake it recognizes |
| Missing or extra line | "This entry also needs to record the cost side of the sale (COGS / Inventory) because the company uses a perpetual system." |
| Wrong date or period | "This adjustment belongs on the last day of the period." |

Partial credit is configurable: per line, or all-or-nothing. Numeric answers use a tolerance (default ±0.5 of the minor unit, or an instructor-set %). Statement and schedule exercises are graded per line item.

### 5.3 Practice sets

Each practice set is a scripted month of source documents for an original company, presented as an "inbox" (invoices, bills, bank statement, memos about adjustments). The student enters everything with the real forms. Checkpoints grade the unadjusted TB, the adjusting entries, the adjusted TB, the statements, the closing entries and the post-closing TB. Two sets are planned: a service company, then a merchandiser.

### 5.4 Instructor mode and its limits (please read)

- The instructor account is protected by an Argon2id password. Instructor-authored answer keys are encrypted with AES-GCM, using a key derived from that password.
- **Honest limitation:** in a fully offline app, the student's own computer has to grade the work and show instant feedback, so it must be able to read the answer key while grading. Encryption stops casual viewing and edits through the UI. A determined student with technical skills could still extract keys from memory or the app bundle. Results exports are signed with HMAC so that tampering is *detectable*; it cannot be *prevented*. If you need graded exams to be tamper-proof, that would require a server, which conflicts with "fully offline". **[Decision]** I recommend accepting this for homework and practice, and treating it as unsuitable for high-stakes exams.
- Distribution is file-based: the instructor exports an **assignment pack** (`.llpack`: exercises, templates, encrypted keys, due dates). Students import it and later export a **results file**. The instructor imports the results files and exports the gradebook as CSV.
- Due dates are checked against the student's computer clock, which a student can change. The `submitted_at` value and the audit-chain hash make clock changes visible on later review. They do not block it.

---

## 6. Module → chapter mapping

The chapter numbers below follow the order in your request. **[Unverified]** I have not checked the 18th edition's table of contents. Please confirm this against your syllabus, because chapter numbers differ between editions.

| # | Module | Main software features it uses / adds |
|---|---|---|
| 1 | Accounting & decision making | Accounting-equation visualizer (A = L + E updates live per transaction), business-form comparison, conceptual-framework quizzes, ethics cases |
| 2 | Basic financial statements | Statement viewer with "trace this number" links between statements |
| 3 | Capturing events | COA editor, journal, posting, T-account view, ledger with running balance, trial balance |
| 4 | Accruals & deferrals | Adjusting-entry wizard (prepaid, unearned, accrued rev/exp, depreciation), adjusted TB, optional reversing entries |
| 5 | Reporting results | Statement generation, closing wizard, post-closing TB, 10-column worksheet |
| 6 | Merchandising | Items, invoices/bills, returns, credit terms (2/10, n/30), FOB terms, perpetual vs periodic toggle, gross profit |
| 7 | Financial assets | Bank reconciliation, petty cash, securities valuation, allowance (% of sales & aging), write-offs/recoveries, notes receivable & interest |
| 8 | Inventories & COGS | Costing engine (specific/FIFO/LIFO/avg × perpetual/periodic), side-by-side comparison, LCNRV, inventory-error effects, turnover |
| 9 | Plant & intangibles | Asset register, capitalization helper, SL/UoO/DB, partial years, revisions, disposals, impairment, amortization |
| 10 | Liabilities | Payroll run (teaching rates), notes payable, bonds with schedules, lease overview, contingencies |
| 11 | Paid-in capital | Stock issuance (par/no-par/stated), preferred, treasury stock, book value per share |
| 12 | Income & retained earnings | Dividends (cash/stock), splits, discontinued ops presentation, EPS (basic; diluted overview), prior-period adjustments, comprehensive income |
| 13 | Statement of cash flows | Auto-built indirect & direct, reconciliation, non-cash disclosure |
| 14 | Analysis | Horizontal/vertical, ratio dashboard, trends across the company's periods |
| A | Time value of money | PV/FV, ordinary annuity & annuity due, linked to bond pricing and note valuation |

### 6.1 Points where current standards differ from your spec

- **Marketable securities** (your spec: "unrealized gains/losses to stockholders' equity"). Under current US GAAP (ASU 2016-01, effective 2018 for public companies), unrealized gains and losses on **equity** securities go to **net income**. Only **available-for-sale debt** securities send them to OCI, which accumulates in stockholders' equity as AOCI. Trading debt securities go to net income. I am confident about this as a general rule but have not checked how the 18th edition presents it. **[Decision]** I recommend implementing all three classifications (trading → NI, AFS debt → OCI/AOCI, equity → NI) and letting the instructor choose which ones appear in exercises.
- **Inventory write-downs:** under US GAAP (ASU 2015-11), lower of cost or **NRV** applies to FIFO and average cost. **LIFO** (and the retail method) still use lower of cost or **market**. IFRS prohibits LIFO. Plan: implement both tests and have the framework setting choose between them.
- **Leases:** an overview under ASC 842 (operating vs finance, right-of-use asset). Full lease accounting is out of scope unless you want it.
- **Payroll:** withholding and employer tax rates are **teaching rates** that users can configure. They are not real tax tables, and the UI says so.

---

## 7. Folder structure (pnpm monorepo)

```
ledgerlab/
├─ package.json                 # pnpm workspaces, scripts: dev, test, lint, build
├─ pnpm-workspace.yaml
├─ tsconfig.base.json
├─ docs/
│  ├─ ARCHITECTURE.md           # this file
│  ├─ BUILD.md                  # build, signing, packaging (deliverable 5)
│  └─ modules/                  # per-module design notes as they're approved
├─ packages/
│  ├─ engine/                   # @ledgerlab/engine — pure TS, zero deps except decimal.js
│  │  ├─ src/
│  │  │  ├─ money.ts            # Money type, minor units, rounding, formatting hooks
│  │  │  ├─ accounts.ts         # types, normal balances, classification helpers
│  │  │  ├─ journal.ts          # DraftEntry, validate(), warnings, explanations
│  │  │  ├─ ledger.ts           # running balances, T-accounts
│  │  │  ├─ trialBalance.ts
│  │  │  ├─ statements/         # income, retainedEarnings, balanceSheet, comprehensive
│  │  │  ├─ closing.ts
│  │  │  ├─ adjustments.ts      # helpers for prepaid/unearned/accrual calculations
│  │  │  ├─ postingRules/       # invoice.ts, bill.ts, receipt.ts, payment.ts, payroll.ts ...
│  │  │  ├─ inventory/          # costing.ts (FIFO/LIFO/avg/specific × perpetual/periodic), lcnrv.ts
│  │  │  ├─ assets/             # depreciation.ts, disposal.ts, impairment.ts
│  │  │  ├─ receivables/        # allowance.ts, aging.ts, notes.ts
│  │  │  ├─ banking/            # reconciliation.ts, pettyCash.ts
│  │  │  ├─ liabilities/        # bonds.ts, notes.ts, payroll.ts
│  │  │  ├─ equity/             # stock.ts, dividends.ts, eps.ts
│  │  │  ├─ cashflow/           # indirect.ts, direct.ts, reconcile.ts
│  │  │  ├─ analysis/           # ratios.ts, horizontalVertical.ts
│  │  │  └─ tvm.ts
│  │  └─ test/                  # Vitest, one file per area (+ golden-file statements)
│  ├─ grader/                   # @ledgerlab/grader
│  ├─ db/                       # @ledgerlab/db — migrations/*.sql, repositories, SqlDriver
│  │  ├─ migrations/company/  migrations/app/
│  │  ├─ src/drivers/tauri.ts  src/drivers/nodeSqlite.ts
│  │  └─ test/
│  ├─ content/                  # @ledgerlab/content — all original
│  │  ├─ coa/                   # service.json, merchandiser.json, corporation.json
│  │  ├─ companies/             # demo-1-service/, demo-2-merchandiser/ (scripted transactions)
│  │  ├─ lessons/<module>/*.mdx
│  │  ├─ exercises/<module>/*.ts  # generator + solver per exercise
│  │  └─ practice-sets/
│  └─ i18n/                     # en.json now; ar.json later
└─ apps/
   └─ desktop/
      ├─ index.html  vite.config.ts
      ├─ src/                   # React app
      │  ├─ app/                # shell, routing, theme, shortcuts, command palette
      │  ├─ features/
      │  │  ├─ company/ journal/ ledger/ customers/ vendors/ inventory/
      │  │  ├─ fixed-assets/ banking/ reports/ learn/ instructor/ settings/
      │  ├─ components/         # MoneyInput, AccountPicker, DataGrid, EntryPreview, TAccount…
      │  └─ lib/                # query keys, formatting, export (pdfmake, exceljs)
      ├─ e2e/                   # Playwright smoke tests
      └─ src-tauri/
         ├─ Cargo.toml  tauri.conf.json  capabilities/
         ├─ icons/
         └─ src/ main.rs  db.rs  backup.rs  crypto.rs  files.rs
```

---

## 8. Seed data plan (deliverable 3)

- **Chart of accounts:** a numbered template (1000s assets, 2000s liabilities, 3000s equity, 4000s revenue, 5000s COGS, 6000s operating expenses, 7000s other income/expense, 8000s tax). There are three variants: service, merchandiser and corporation. The corporation variant adds stock classes, APIC, treasury stock, AOCI and bonds.
- **Demo company 1 (service):** an invented small firm, for example a mobile bike-repair and tune-up service. It has about two months of transactions, open receivables, a prepaid insurance policy, a vehicle to depreciate and an unearned-revenue maintenance plan.
- **Demo company 2 (merchandiser, corporation):** an invented retailer, for example a store selling refurbished laptops. It has inventory under perpetual FIFO, credit terms, returns, freight, bank reconciliation items, a note payable, a bond issue, stock issuance and treasury stock. That gives enough data for a full cash flow statement and ratio dashboard.
- Both companies, and all their names and numbers, are invented. Any resemblance to textbook problems will be avoided deliberately.

---

## 9. Testing strategy (deliverable 4)

- **Engine unit tests (Vitest):** balancing and validation, posting rules for each form, TB variants, closing (temporary accounts zeroed and RE updated by net income − dividends), depreciation (SL/UoO/DDB with the switch to SL and the salvage floor, partial years, revisions), inventory costing (all methods × both systems, returns, LIFO liquidation), bond amortization (premium/discount; the schedule ends exactly at face value), TVM, cash flow (indirect = direct net operating cash; the change in cash ties to the balance sheet), ratios.
- **Invariant/property tests (fast-check):** the following must hold for randomly generated valid entries:
  - total debits = total credits;
  - A = L + E at every date;
  - net income on the income statement = the change in RE − dividends + prior-period adjustments;
  - the change in cash on the cash flow statement = the change in the balance sheet cash accounts;
  - the post-closing TB has no temporary account with a balance.
- **Hand-computed fixtures:** for each costing and amortization method I will compute the expected results by hand first. The tests then check the code against those numbers, not against output from the code itself.
- **DB tests:** migrations, atomic posting (a failure mid-transaction leaves nothing behind), closed-period rejection, audit-log immutability triggers, backup and restore round-trip.
- **UI:** Playwright end-to-end tests against the Vite dev build. Since M2 they run on a real SQLite (sql.js/WebAssembly) rather than a mock. A WebDriver smoke test drives the real Tauri binary on Linux.

---

## 10. Build & packaging overview (full steps in BUILD.md, deliverable 5)

- **Prerequisites:** Node 20+, pnpm, Rust (stable), and the Tauri 2 system prerequisites (Xcode Command Line Tools on macOS; MSVC Build Tools and WebView2 on Windows).
- **macOS:** `pnpm tauri build --target universal-apple-darwin` produces a `.app` and a `.dmg` that run on both Intel and Apple Silicon. **Signing:** you need an Apple Developer Program membership (paid annual fee) and a "Developer ID Application" certificate, plus **notarization** through `notarytool`. Tauri's bundler supports this through environment variables. Without it, users see a Gatekeeper warning and must right-click → Open, or allow the app in System Settings.
- **Windows:** `pnpm tauri build` produces an NSIS `.exe` and a WiX `.msi`. **Signing:** use an OV/EV code-signing certificate or Azure Trusted Signing. Unsigned installers trigger SmartScreen warnings. The WebView2 runtime is bootstrapped by the installer when it is missing.
- **Where to build:** each OS's installers should be built on that OS. Cross-compiling Windows installers from macOS or Linux is experimental in Tauri **[Unverified for the current release]**. The recommended path is a GitHub Actions matrix with `tauri-action`, signing secrets stored as repo secrets, and artifacts attached to a draft release.
- I can only build and test the **Linux** side in this environment. I cannot produce or test the signed `.dmg`/`.exe` myself, so the macOS and Windows builds will need to run on your machines or in CI.

---

## 11. Proposed build order (each step is a separate approval)

| Step | Scope | Deliverables |
|---|---|---|
| **M0** | Monorepo scaffold + **engine core**: money, accounts, journal validation, ledger, TB (3 kinds), IS/RE/BS, closing | Code + unit and property tests. No UI yet |
| **M1** | DB package: company-file schema/migrations, repositories, atomic posting, periods, audit log, backup/restore; seed COA | Tests on node:sqlite |
| **M2** | Desktop shell: Tauri + React, sidebar, company open/create, Journal, Ledger/T-accounts, TB, statements, light/dark, shortcuts, currency settings | Runnable app (Linux dev build verified here) |
| **M3** | Learning framework: lessons, exercise runner, grader, progress tracker; content for Modules 1–3 | |
| **M4** | Modules 4–5: adjusting wizard, worksheet, closing wizard; service practice set; Demo company 1 | |
| **M5** | Module 6 + forms (invoice, bill, receipt, payment) with "Show me the entry"; Customers/Vendors | |
| **M6** | Module 7 (banking, receivables, securities) | |
| **M7** | Module 8 (inventory costing) + merchandiser practice set; Demo company 2 | |
| **M8** | Module 9 (fixed assets) | |
| **M9** | Module 10 + TVM appendix (payroll, notes, bonds, leases overview, contingencies) | |
| **M10** | Modules 11–12 (equity, dividends, EPS, OCI) | |
| **M11** | Modules 13–14 (cash flows, analysis dashboard) | |
| **M12** | Instructor mode, assignment packs, CSV export; PDF/Excel export polish | |
| **M13** | CI pipeline, BUILD.md, signing configuration | |

---

## 12. Decisions needed before M0

1. **Stack:** Tauri 2 + React + TS, with custom rusqlite commands instead of `tauri-plugin-sql`. *(Recommended)*
2. **One SQLite file per company** plus a separate `app.db` for users and progress. *(Recommended)*
3. **Answer-key security:** accept that the offline design gives deterrence and tamper detection, not true exam security. *(Recommended for homework/practice use)*
4. **Securities treatment:** implement current GAAP (equity → NI, AFS debt → OCI) with instructor-selectable exposure, rather than "all unrealized gains to equity". *(Recommended)*
5. **Chapter mapping:** confirm that Modules 1–14 correspond to Chapters 1–14 of your edition.
6. **App name:** keep "LedgerLab" or provide one.
7. **Build order:** approve M0 (engine core + tests) as the first coding step.
