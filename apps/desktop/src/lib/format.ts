import { formatMoney, parseMoney, type Account, type Minor } from '@ledgerlab/engine';
import { createContext, useCallback, useContext } from 'react';
import { useOptionalCompanyInfo } from '../session/queries';
import { useSettings } from './settings';

export interface MoneyFormat {
  currency: string;
  minorUnits: number;
}

/** Forces a currency for a subtree. Exercises are written in USD whatever company is open. */
export const MoneyFormatOverride = createContext<MoneyFormat | null>(null);

/** Formatter bound to the open company's currency (USD when none is open) and the user's display settings. */
export function useMoney() {
  const override = useContext(MoneyFormatOverride);
  const { data: info } = useOptionalCompanyInfo();
  const { settings } = useSettings();
  const currency = override?.currency ?? info?.currency ?? 'USD';
  const minorUnits = override?.minorUnits ?? info?.minorUnits ?? 2;

  const fmt = useCallback(
    (amount: Minor, opts: { symbol?: boolean; blankZero?: boolean } = {}) => {
      if (opts.blankZero && amount === 0) return '';
      return formatMoney(amount, { currency, minorUnits, accounting: settings.accountingNegatives, symbol: opts.symbol ?? false });
    },
    [currency, minorUnits, settings.accountingNegatives],
  );
  const parse = useCallback((text: string) => parseMoney(text, minorUnits), [minorUnits]);
  return { fmt, parse, currency, minorUnits };
}

export function useAccountLabel() {
  const { settings } = useSettings();
  return useCallback((a: Pick<Account, 'code' | 'name'>) => (settings.showAccountCodes ? `${a.code} · ${a.name}` : a.name), [settings.showAccountCodes]);
}

const DATE_FMT = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
export const formatDate = (iso: string): string => DATE_FMT.format(new Date(`${iso}T00:00:00Z`));

export const todayIso = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const ENTRY_TYPE_LABEL: Record<string, string> = {
  standard: 'Standard',
  adjusting: 'Adjusting',
  closing: 'Closing',
  reversing: 'Reversing',
  opening: 'Opening',
  correcting: 'Correcting',
};

export const TYPE_LABEL: Record<Account['type'], string> = {
  asset: 'Asset',
  liability: 'Liability',
  equity: 'Equity',
  revenue: 'Revenue',
  expense: 'Expense',
};
