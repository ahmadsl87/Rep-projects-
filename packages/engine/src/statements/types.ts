import type { Minor } from '../money';

export type StatementLineKind = 'account' | 'contra' | 'net' | 'subtotal' | 'total';

export interface StatementLine {
  label: string;
  /** Amount as presented: positive adds to the section, negative is deducted. */
  amount: Minor;
  kind: StatementLineKind;
  accountId?: string;
  indent: number;
}

export interface StatementSection {
  key: string;
  label: string;
  lines: StatementLine[];
  total: Minor;
}

export const accountLine = (accountId: string, label: string, amount: Minor, indent = 1): StatementLine => ({
  accountId,
  label,
  amount,
  kind: 'account',
  indent,
});

export const sumLines = (lines: readonly StatementLine[]): Minor =>
  lines.filter((l) => l.kind === 'account' || l.kind === 'contra').reduce((s, l) => s + l.amount, 0);
