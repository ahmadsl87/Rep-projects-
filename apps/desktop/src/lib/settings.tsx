/**
 * Per-device display preferences (theme, number style). Kept in localStorage
 * because they are personal conveniences, not accounting data.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export interface Settings {
  theme: 'system' | 'light' | 'dark';
  /** Show negatives as (1,234.00). */
  accountingNegatives: boolean;
  /** Show account numbers next to names. */
  showAccountCodes: boolean;
  language: 'en';
}

const DEFAULTS: Settings = { theme: 'system', accountingNegatives: true, showAccountCodes: true, language: 'en' };
const KEY = 'ledgerlab.settings';

function load(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

const Ctx = createContext<{ settings: Settings; update: (patch: Partial<Settings>) => void } | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(load);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* storage unavailable */
    }
  }, [settings]);

  const value = useMemo(() => ({ settings, update: (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })) }), [settings]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSettings outside SettingsProvider');
  return ctx;
}
