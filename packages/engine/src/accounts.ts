/**
 * Chart of accounts: account types, subtypes, normal balances and the Chart
 * container used by every other part of the engine.
 */
import { errorIssue, warningIssue, type Issue } from './issues';

export const ACCOUNT_TYPES = ['asset', 'liability', 'equity', 'revenue', 'expense'] as const;
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export type NormalBalance = 'debit' | 'credit';

interface SubtypeInfo {
  readonly type: AccountType;
  readonly normal: NormalBalance;
  /** Contra accounts carry the opposite balance to the type's usual one. */
  readonly contra: boolean;
  /** Temporary (nominal) accounts are closed at year end. */
  readonly temporary: boolean;
  readonly label: string;
}

const s = (type: AccountType, normal: NormalBalance, label: string, contra = false, temporary = false): SubtypeInfo => ({
  type,
  normal,
  contra,
  temporary,
  label,
});

/** Subtypes drive statement layout, closing, and the teaching warnings. */
export const SUBTYPES = {
  // assets
  cash: s('asset', 'debit', 'Cash and cash equivalents'),
  current_receivable: s('asset', 'debit', 'Receivables'),
  inventory: s('asset', 'debit', 'Inventory'),
  prepaid: s('asset', 'debit', 'Prepaid expenses'),
  short_term_investment: s('asset', 'debit', 'Short-term investments'),
  other_current_asset: s('asset', 'debit', 'Other current assets'),
  long_term_investment: s('asset', 'debit', 'Long-term investments'),
  ppe: s('asset', 'debit', 'Property, plant and equipment'),
  intangible: s('asset', 'debit', 'Intangible assets'),
  other_asset: s('asset', 'debit', 'Other assets'),
  contra_asset: s('asset', 'credit', 'Contra asset', true),
  // liabilities
  current_liability: s('liability', 'credit', 'Current liabilities'),
  unearned_revenue: s('liability', 'credit', 'Unearned revenue'),
  payroll_liability: s('liability', 'credit', 'Payroll liabilities'),
  long_term_liability: s('liability', 'credit', 'Long-term liabilities'),
  contra_liability: s('liability', 'debit', 'Contra liability', true),
  // equity
  paid_in_capital: s('equity', 'credit', 'Capital stock'),
  apic: s('equity', 'credit', 'Additional paid-in capital'),
  retained_earnings: s('equity', 'credit', 'Retained earnings'),
  treasury_stock: s('equity', 'debit', 'Treasury stock', true),
  aoci: s('equity', 'credit', 'Accumulated other comprehensive income'),
  dividends: s('equity', 'debit', 'Dividends', true, true),
  income_summary: s('equity', 'credit', 'Income summary', false, true),
  // revenue
  operating_revenue: s('revenue', 'credit', 'Revenue', false, true),
  contra_revenue: s('revenue', 'debit', 'Contra revenue', true, true),
  other_income: s('revenue', 'credit', 'Other income', false, true),
  gain: s('revenue', 'credit', 'Gains', false, true),
  // expenses
  cogs: s('expense', 'debit', 'Cost of goods sold', false, true),
  /** Periodic system: purchase returns and allowances, purchase discounts. */
  contra_cogs: s('expense', 'credit', 'Contra cost of goods sold', true, true),
  operating_expense: s('expense', 'debit', 'Operating expenses', false, true),
  other_expense: s('expense', 'debit', 'Other expenses', false, true),
  loss: s('expense', 'debit', 'Losses', false, true),
  income_tax: s('expense', 'debit', 'Income tax expense', false, true),
} as const satisfies Record<string, SubtypeInfo>;

export type AccountSubtype = keyof typeof SUBTYPES;

export function isSubtype(value: unknown): value is AccountSubtype {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SUBTYPES, value);
}

export function subtypeInfo(subtype: AccountSubtype): SubtypeInfo {
  return SUBTYPES[subtype];
}

export const CURRENT_ASSET_SUBTYPES: ReadonlySet<AccountSubtype> = new Set([
  'cash',
  'current_receivable',
  'inventory',
  'prepaid',
  'short_term_investment',
  'other_current_asset',
]);

export const CURRENT_LIABILITY_SUBTYPES: ReadonlySet<AccountSubtype> = new Set([
  'current_liability',
  'unearned_revenue',
  'payroll_liability',
]);

export type SystemRole =
  | 'retained_earnings'
  | 'income_summary'
  | 'dividends'
  | 'cash_default'
  | 'ar_control'
  | 'ap_control'
  | 'inventory_control';

/** Subtype each system role must have (roles not listed are unrestricted). */
const ROLE_SUBTYPES: Partial<Record<SystemRole, AccountSubtype>> = {
  retained_earnings: 'retained_earnings',
  income_summary: 'income_summary',
  dividends: 'dividends',
  cash_default: 'cash',
  ar_control: 'current_receivable',
  ap_control: 'current_liability',
  inventory_control: 'inventory',
};

export type CashFlowTag = 'cash' | 'operating' | 'investing' | 'financing' | 'noncash';

export interface Account {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly type: AccountType;
  readonly subtype: AccountSubtype;
  readonly normalBalance: NormalBalance;
  readonly isContra: boolean;
  readonly isTemporary: boolean;
  /** For contra accounts: the account it is presented against (e.g. Equipment for Accumulated Depreciation). */
  readonly contraOfId?: string;
  readonly parentId?: string;
  /** Summary accounts group others and cannot be posted to. */
  readonly isHeader: boolean;
  readonly isActive: boolean;
  readonly systemRole?: SystemRole;
  readonly cashFlowTag?: CashFlowTag;
  readonly description?: string;
}

export interface AccountInput {
  id: string;
  code: string;
  name: string;
  subtype: AccountSubtype;
  normalBalance?: NormalBalance;
  contraOfId?: string;
  parentId?: string;
  isHeader?: boolean;
  isActive?: boolean;
  systemRole?: SystemRole;
  cashFlowTag?: CashFlowTag;
  description?: string;
}

/** Build an Account, deriving type, normal balance, contra and temporary flags from the subtype. */
export function defineAccount(input: AccountInput): Account {
  if (!isSubtype(input.subtype)) throw new RangeError(`Unknown account subtype "${String(input.subtype)}"`);
  const info = SUBTYPES[input.subtype];
  const account: Account = {
    id: input.id,
    code: input.code,
    name: input.name,
    type: info.type,
    subtype: input.subtype,
    normalBalance: input.normalBalance ?? info.normal,
    isContra: info.contra,
    isTemporary: info.temporary,
    isHeader: input.isHeader ?? false,
    isActive: input.isActive ?? true,
    ...(input.contraOfId !== undefined && { contraOfId: input.contraOfId }),
    ...(input.parentId !== undefined && { parentId: input.parentId }),
    ...(input.systemRole !== undefined && { systemRole: input.systemRole }),
    ...(input.cashFlowTag !== undefined && { cashFlowTag: input.cashFlowTag }),
    ...(input.description !== undefined && { description: input.description }),
  };
  return Object.freeze(account);
}

/** Check a set of accounts for structural problems. Errors make a chart unusable. */
export function validateChart(accounts: readonly Account[]): Issue[] {
  const issues: Issue[] = [];
  const ids = new Map<string, Account>();
  const codes = new Set<string>();
  const roles = new Map<SystemRole, Account>();

  for (const a of accounts) {
    if (ids.has(a.id)) issues.push(errorIssue('CHART_DUPLICATE_ID', `Account id "${a.id}" is used more than once.`, { accountId: a.id }));
    ids.set(a.id, a);
    if (codes.has(a.code)) {
      issues.push(errorIssue('CHART_DUPLICATE_CODE', `Account number ${a.code} is used more than once. Each account needs its own number.`, { accountId: a.id }));
    }
    codes.add(a.code);

    if (!isSubtype(a.subtype)) {
      issues.push(errorIssue('CHART_UNKNOWN_SUBTYPE', `Account ${a.code} has an unknown subtype "${String(a.subtype)}".`, { accountId: a.id }));
      continue;
    }
    const info = SUBTYPES[a.subtype];
    if (a.type !== info.type) {
      issues.push(
        errorIssue('CHART_TYPE_MISMATCH', `Account ${a.code} ${a.name} is marked as ${a.type}, but its subtype "${a.subtype}" belongs to ${info.type}.`, {
          accountId: a.id,
        }),
      );
    }
    if (a.normalBalance !== info.normal && a.subtype !== 'aoci') {
      issues.push(
        warningIssue(
          'CHART_NORMAL_BALANCE_UNUSUAL',
          `${a.name} is set to a normal ${a.normalBalance} balance; ${info.label.toLowerCase()} accounts normally carry a ${info.normal} balance.`,
          { accountId: a.id },
        ),
      );
    }
    if (a.systemRole) {
      if (roles.has(a.systemRole)) {
        issues.push(errorIssue('CHART_DUPLICATE_ROLE', `More than one account is assigned the "${a.systemRole}" role.`, { accountId: a.id }));
      }
      roles.set(a.systemRole, a);
      const required = ROLE_SUBTYPES[a.systemRole];
      if (required && a.subtype !== required) {
        issues.push(
          errorIssue('CHART_ROLE_SUBTYPE_MISMATCH', `The "${a.systemRole}" role must be on a ${required} account, but ${a.name} is ${a.subtype}.`, {
            accountId: a.id,
          }),
        );
      }
    }
  }

  for (const a of accounts) {
    if (a.contraOfId === undefined) continue;
    const parent = ids.get(a.contraOfId);
    if (!parent || parent.isContra || parent.type !== a.type || parent.id === a.id) {
      issues.push(
        errorIssue('CHART_BAD_CONTRA_PARENT', `${a.name} is linked to an account that is missing, is itself a contra account, or is a different type.`, {
          accountId: a.id,
        }),
      );
    }
  }
  return issues;
}

export class ChartError extends Error {
  constructor(readonly issues: Issue[]) {
    super(`Invalid chart of accounts:\n${issues.map((i) => `- ${i.message}`).join('\n')}`);
    this.name = 'ChartError';
  }
}

/** An immutable, validated chart of accounts with fast lookups. */
export class Chart {
  readonly accounts: readonly Account[];
  private readonly byId: ReadonlyMap<string, Account>;
  private readonly byCode: ReadonlyMap<string, Account>;

  constructor(accounts: readonly Account[]) {
    const errors = validateChart(accounts).filter((i) => i.severity === 'error');
    if (errors.length > 0) throw new ChartError(errors);
    this.accounts = Object.freeze([...accounts].sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true })));
    this.byId = new Map(this.accounts.map((a) => [a.id, a]));
    this.byCode = new Map(this.accounts.map((a) => [a.code, a]));
  }

  static from(inputs: readonly AccountInput[]): Chart {
    return new Chart(inputs.map(defineAccount));
  }

  get(id: string): Account | undefined {
    return this.byId.get(id);
  }

  getByCode(code: string): Account | undefined {
    return this.byCode.get(code);
  }

  require(id: string): Account {
    const a = this.byId.get(id);
    if (!a) throw new RangeError(`Unknown account id "${id}"`);
    return a;
  }

  byRole(role: SystemRole): Account | undefined {
    return this.accounts.find((a) => a.systemRole === role);
  }

  /** Accounts with the given subtype(s), in account-number order. */
  ofSubtype(...subtypes: AccountSubtype[]): Account[] {
    const set = new Set(subtypes);
    return this.accounts.filter((a) => set.has(a.subtype));
  }

  /** The Retained Earnings account: the one with the role, else the only retained_earnings account. */
  retainedEarnings(): Account {
    const found = this.findRoleOrUniqueSubtype('retained_earnings', 'retained_earnings');
    if (!found) throw new RangeError('The chart has no Retained Earnings account (assign the retained_earnings role).');
    return found;
  }

  incomeSummary(): Account | undefined {
    return this.findRoleOrUniqueSubtype('income_summary', 'income_summary');
  }

  contrasOf(accountId: string): Account[] {
    return this.accounts.filter((a) => a.contraOfId === accountId);
  }

  private findRoleOrUniqueSubtype(role: SystemRole, subtype: AccountSubtype): Account | undefined {
    const byRole = this.byRole(role);
    if (byRole) return byRole;
    const candidates = this.ofSubtype(subtype).filter((a) => a.isActive && !a.isHeader);
    return candidates.length === 1 ? candidates[0] : undefined;
  }
}

/** Natural balance of an account: positive when it is on the account's normal side. */
export function normalSign(normal: NormalBalance): 1 | -1 {
  return normal === 'debit' ? 1 : -1;
}
