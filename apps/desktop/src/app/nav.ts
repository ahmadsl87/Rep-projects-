import type { IconName } from '../components/Icon';

export type ViewId = 'practice' | 'company' | 'journal' | 'ledger' | 'customers' | 'vendors' | 'inventory' | 'fixedAssets' | 'banking' | 'reports' | 'learn';

export interface NavItem {
  id: ViewId;
  icon: IconName;
  /** Build step that delivers it, when not available yet. */
  comingIn?: string;
}

/** Shown above the others only in a practice-set company file. */
export const PRACTICE_NAV: NavItem = { id: 'practice', icon: 'sparkle' };

/** Same order as the specification's sidebar. */
export const NAV: NavItem[] = [
  { id: 'company', icon: 'company' },
  { id: 'journal', icon: 'journal' },
  { id: 'ledger', icon: 'ledger' },
  { id: 'customers', icon: 'customers', comingIn: 'M5' },
  { id: 'vendors', icon: 'vendors', comingIn: 'M5' },
  { id: 'inventory', icon: 'inventory', comingIn: 'M7' },
  { id: 'fixedAssets', icon: 'assets', comingIn: 'M8' },
  { id: 'banking', icon: 'banking', comingIn: 'M6' },
  { id: 'reports', icon: 'reports' },
  { id: 'learn', icon: 'learn' },
];
