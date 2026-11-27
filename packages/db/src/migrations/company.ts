/**
 * Company-file migrations. Each migration runs in its own transaction and is
 * recorded in schema_migrations. Never edit a released migration; add a new one.
 *
 * Migration 1 creates the core ledger. Later modules add their own tables
 * (documents, inventory, fixed assets, …) in further migrations.
 *
 * The triggers are a safety net beneath the engine's validation: even if
 * application code has a bug, the file itself refuses unbalanced postings,
 * edits to posted entries, postings into closed periods, and edits to the
 * audit log.
 */
import type { Migration } from '../migrate';

const V1_CORE = /* sql */ `
CREATE TABLE company (
  id TEXT PRIMARY KEY,
  singleton INTEGER NOT NULL DEFAULT 1 UNIQUE CHECK (singleton = 1),
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  legal_form TEXT NOT NULL CHECK (legal_form IN ('sole_prop','partnership','corporation','llc')),
  industry TEXT NOT NULL CHECK (industry IN ('service','merchandising','manufacturing')),
  currency TEXT NOT NULL DEFAULT 'USD',
  minor_units INTEGER NOT NULL DEFAULT 2 CHECK (minor_units BETWEEN 0 AND 4),
  inventory_system TEXT NOT NULL DEFAULT 'perpetual' CHECK (inventory_system IN ('perpetual','periodic')),
  inventory_method TEXT NOT NULL DEFAULT 'fifo' CHECK (inventory_method IN ('specific','fifo','lifo','wavg')),
  framework TEXT NOT NULL DEFAULT 'us_gaap' CHECK (framework IN ('us_gaap','ifrs')),
  fiscal_year_start_month INTEGER NOT NULL DEFAULT 1 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
  chart_template TEXT,
  is_exercise INTEGER NOT NULL DEFAULT 0 CHECK (is_exercise IN (0,1)),
  exercise_ref TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE fiscal_years (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  CHECK (start_date <= end_date)
);

CREATE TABLE periods (
  id TEXT PRIMARY KEY,
  fiscal_year_id TEXT NOT NULL REFERENCES fiscal_years(id),
  period_no INTEGER NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','locked')),
  closed_at TEXT,
  closed_by TEXT,
  UNIQUE (fiscal_year_id, period_no),
  CHECK (start_date <= end_date)
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL CHECK (length(trim(name)) > 0),
  name_ar TEXT,
  type TEXT NOT NULL CHECK (type IN ('asset','liability','equity','revenue','expense')),
  subtype TEXT NOT NULL,
  normal_balance TEXT NOT NULL CHECK (normal_balance IN ('debit','credit')),
  is_contra INTEGER NOT NULL DEFAULT 0 CHECK (is_contra IN (0,1)),
  is_temporary INTEGER NOT NULL DEFAULT 0 CHECK (is_temporary IN (0,1)),
  contra_of_id TEXT REFERENCES accounts(id) DEFERRABLE INITIALLY DEFERRED,
  parent_id TEXT REFERENCES accounts(id) DEFERRABLE INITIALLY DEFERRED,
  is_header INTEGER NOT NULL DEFAULT 0 CHECK (is_header IN (0,1)),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0,1)),
  system_role TEXT UNIQUE,
  cash_flow_tag TEXT CHECK (cash_flow_tag IN ('cash','operating','investing','financing','noncash')),
  statement_line TEXT,
  is_oci INTEGER NOT NULL DEFAULT 0 CHECK (is_oci IN (0,1)),
  description TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE journal_entries (
  id TEXT PRIMARY KEY,
  entry_no INTEGER UNIQUE,
  entry_date TEXT NOT NULL,
  period_id TEXT REFERENCES periods(id),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('standard','adjusting','closing','reversing','opening','correcting')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN
    ('manual','invoice','bill','receipt','payment','payroll','inventory','depreciation','bank','system','exercise')),
  source_doc_id TEXT,
  memo TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','posted','void')),
  reverses_entry_id TEXT REFERENCES journal_entries(id),
  voided_by_entry_id TEXT REFERENCES journal_entries(id),
  auto_reverse_date TEXT,
  created_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  posted_at TEXT,
  posted_by TEXT,
  CHECK (status = 'draft' OR (entry_no IS NOT NULL AND period_id IS NOT NULL AND posted_at IS NOT NULL))
);
CREATE INDEX ix_entries_date ON journal_entries(entry_date);
CREATE INDEX ix_entries_status ON journal_entries(status);
CREATE UNIQUE INDEX ux_entries_reverses ON journal_entries(reverses_entry_id) WHERE reverses_entry_id IS NOT NULL;

CREATE TABLE journal_lines (
  id TEXT PRIMARY KEY,
  entry_id TEXT NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
  line_no INTEGER NOT NULL,
  account_id TEXT NOT NULL REFERENCES accounts(id),
  debit_minor INTEGER NOT NULL DEFAULT 0 CHECK (debit_minor >= 0),
  credit_minor INTEGER NOT NULL DEFAULT 0 CHECK (credit_minor >= 0),
  memo TEXT,
  CHECK ((debit_minor = 0) <> (credit_minor = 0)),
  UNIQUE (entry_id, line_no)
);
CREATE INDEX ix_lines_account ON journal_lines(account_id);
CREATE INDEX ix_lines_entry ON journal_lines(entry_id);

CREATE TABLE audit_log (
  seq INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT,
  before_json TEXT,
  after_json TEXT,
  prev_hash TEXT,
  hash TEXT NOT NULL
);

-- ── Journal integrity ─────────────────────────────────────────────
CREATE TRIGGER trg_je_insert_draft BEFORE INSERT ON journal_entries
WHEN NEW.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'JE_INSERT_NOT_DRAFT'); END;

CREATE TRIGGER trg_je_post BEFORE UPDATE OF status ON journal_entries
WHEN OLD.status = 'draft' AND NEW.status <> 'draft'
BEGIN
  SELECT RAISE(ABORT, 'JE_BAD_TRANSITION') WHERE NEW.status <> 'posted';
  SELECT RAISE(ABORT, 'JE_TOO_FEW_LINES')
    WHERE (SELECT COUNT(*) FROM journal_lines WHERE entry_id = NEW.id) < 2;
  SELECT RAISE(ABORT, 'JE_UNBALANCED')
    WHERE (SELECT COALESCE(SUM(debit_minor), 0) - COALESCE(SUM(credit_minor), 0) FROM journal_lines WHERE entry_id = NEW.id) <> 0;
  SELECT RAISE(ABORT, 'JE_NO_PERIOD')
    WHERE NOT EXISTS (SELECT 1 FROM periods WHERE id = NEW.period_id AND NEW.entry_date BETWEEN start_date AND end_date);
  SELECT RAISE(ABORT, 'JE_PERIOD_CLOSED')
    WHERE (SELECT status FROM periods WHERE id = NEW.period_id) <> 'open';
  SELECT RAISE(ABORT, 'JE_ACCOUNT_NOT_POSTABLE')
    WHERE EXISTS (SELECT 1 FROM journal_lines l JOIN accounts a ON a.id = l.account_id
                  WHERE l.entry_id = NEW.id AND (a.is_header = 1 OR a.is_active = 0));
END;

CREATE TRIGGER trg_je_immutable BEFORE UPDATE ON journal_entries
WHEN OLD.status <> 'draft' AND NOT (
  OLD.status = 'posted' AND NEW.status = 'void'
  AND OLD.voided_by_entry_id IS NULL AND NEW.voided_by_entry_id IS NOT NULL
  AND NEW.id IS OLD.id AND NEW.entry_no IS OLD.entry_no AND NEW.entry_date IS OLD.entry_date
  AND NEW.period_id IS OLD.period_id AND NEW.entry_type IS OLD.entry_type AND NEW.source IS OLD.source
  AND NEW.source_doc_id IS OLD.source_doc_id AND NEW.memo IS OLD.memo
  AND NEW.reverses_entry_id IS OLD.reverses_entry_id AND NEW.auto_reverse_date IS OLD.auto_reverse_date
  AND NEW.created_at IS OLD.created_at AND NEW.created_by IS OLD.created_by
  AND NEW.posted_at IS OLD.posted_at AND NEW.posted_by IS OLD.posted_by)
BEGIN SELECT RAISE(ABORT, 'JE_IMMUTABLE'); END;

CREATE TRIGGER trg_je_no_delete BEFORE DELETE ON journal_entries
WHEN OLD.status <> 'draft'
BEGIN SELECT RAISE(ABORT, 'JE_IMMUTABLE'); END;

CREATE TRIGGER trg_jl_insert BEFORE INSERT ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE id = NEW.entry_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'JE_IMMUTABLE'); END;

CREATE TRIGGER trg_jl_update BEFORE UPDATE ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE id = OLD.entry_id) <> 'draft'
  OR (SELECT status FROM journal_entries WHERE id = NEW.entry_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'JE_IMMUTABLE'); END;

CREATE TRIGGER trg_jl_delete BEFORE DELETE ON journal_lines
WHEN (SELECT status FROM journal_entries WHERE id = OLD.entry_id) <> 'draft'
BEGIN SELECT RAISE(ABORT, 'JE_IMMUTABLE'); END;

-- ── Periods ───────────────────────────────────────────────────────
CREATE TRIGGER trg_period_locked BEFORE UPDATE ON periods
WHEN OLD.status = 'locked'
BEGIN SELECT RAISE(ABORT, 'PERIOD_LOCKED'); END;

CREATE TRIGGER trg_period_reopen BEFORE UPDATE OF status ON periods
WHEN NEW.status = 'open' AND OLD.status <> 'open'
  AND (SELECT status FROM fiscal_years WHERE id = NEW.fiscal_year_id) = 'closed'
BEGIN SELECT RAISE(ABORT, 'FISCAL_YEAR_CLOSED'); END;

CREATE TRIGGER trg_period_dates BEFORE UPDATE OF start_date, end_date, fiscal_year_id ON periods
WHEN EXISTS (SELECT 1 FROM journal_entries WHERE period_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'PERIOD_IN_USE'); END;

CREATE TRIGGER trg_fy_closed BEFORE UPDATE ON fiscal_years
WHEN OLD.status = 'closed'
BEGIN SELECT RAISE(ABORT, 'FISCAL_YEAR_CLOSED'); END;

-- ── Accounts ──────────────────────────────────────────────────────
CREATE TRIGGER trg_account_in_use BEFORE UPDATE OF type, subtype, normal_balance ON accounts
WHEN EXISTS (SELECT 1 FROM journal_lines WHERE account_id = OLD.id)
  AND (NEW.type IS NOT OLD.type OR NEW.subtype IS NOT OLD.subtype OR NEW.normal_balance IS NOT OLD.normal_balance)
BEGIN SELECT RAISE(ABORT, 'ACCOUNT_IN_USE'); END;

CREATE TRIGGER trg_account_no_delete BEFORE DELETE ON accounts
WHEN EXISTS (SELECT 1 FROM journal_lines WHERE account_id = OLD.id)
BEGIN SELECT RAISE(ABORT, 'ACCOUNT_IN_USE'); END;

-- ── Audit log is append-only ──────────────────────────────────────
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_log
BEGIN SELECT RAISE(ABORT, 'AUDIT_APPEND_ONLY'); END;

CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_log
BEGIN SELECT RAISE(ABORT, 'AUDIT_APPEND_ONLY'); END;
`;

export const COMPANY_MIGRATIONS: readonly Migration[] = [{ version: 1, name: 'core ledger', sql: V1_CORE }];

export const COMPANY_SCHEMA_VERSION = COMPANY_MIGRATIONS.length;
