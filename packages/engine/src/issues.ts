/**
 * Validation issues. Each issue has a stable `code` (for translation and for
 * the grader), a severity, and a plain-language English `message` that
 * explains *why* — the UI shows it directly to students.
 */

export type Severity = 'error' | 'warning';

export type IssueCode =
  // chart of accounts
  | 'CHART_DUPLICATE_ID'
  | 'CHART_DUPLICATE_CODE'
  | 'CHART_UNKNOWN_SUBTYPE'
  | 'CHART_TYPE_MISMATCH'
  | 'CHART_NORMAL_BALANCE_UNUSUAL'
  | 'CHART_BAD_CONTRA_PARENT'
  | 'CHART_DUPLICATE_ROLE'
  | 'CHART_ROLE_SUBTYPE_MISMATCH'
  // journal entry errors
  | 'JE_INVALID_DATE'
  | 'JE_TOO_FEW_LINES'
  | 'JE_UNKNOWN_ACCOUNT'
  | 'JE_INACTIVE_ACCOUNT'
  | 'JE_HEADER_ACCOUNT'
  | 'JE_LINE_BOTH_SIDES'
  | 'JE_LINE_EMPTY'
  | 'JE_NEGATIVE_AMOUNT'
  | 'JE_NOT_WHOLE_MINOR'
  | 'JE_UNBALANCED'
  | 'JE_NO_PERIOD'
  | 'JE_PERIOD_CLOSED'
  // journal entry warnings
  | 'JE_SAME_ACCOUNT_BOTH_SIDES'
  | 'JE_REVENUE_DEBITED'
  | 'JE_EXPENSE_CREDITED'
  | 'JE_DIVIDENDS_CREDITED'
  | 'JE_RETAINED_EARNINGS_DIRECT'
  | 'JE_INCOME_SUMMARY_OUTSIDE_CLOSING'
  | 'JE_ADJUSTING_TOUCHES_CASH'
  | 'JE_CLOSING_PERMANENT_ACCOUNT'
  // book operations
  | 'BOOK_UNKNOWN_ENTRY'
  | 'BOOK_CANNOT_VOID'
  // persistence
  | 'DB_REJECTED';

export interface Issue {
  code: IssueCode;
  severity: Severity;
  message: string;
  /** 0-based index of the journal line the issue refers to, if any. */
  lineIndex?: number;
  accountId?: string;
  params?: Record<string, string | number>;
}

export function errorIssue(code: IssueCode, message: string, extra: Partial<Issue> = {}): Issue {
  return { ...extra, code, severity: 'error', message };
}

export function warningIssue(code: IssueCode, message: string, extra: Partial<Issue> = {}): Issue {
  return { ...extra, code, severity: 'warning', message };
}
