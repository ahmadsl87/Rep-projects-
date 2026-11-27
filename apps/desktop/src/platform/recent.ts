/** Recently opened company files (desktop only). A per-device convenience kept in localStorage. */
import type { RecentFile } from './types';

const KEY = 'ledgerlab.recent';

export function recentFiles(): RecentFile[] {
  try {
    const raw = localStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as RecentFile[]) : [];
    return Array.isArray(list) ? list.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(file: RecentFile): void {
  try {
    const list = [file, ...recentFiles().filter((f) => f.path !== file.path)].slice(0, 8);
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage unavailable: nothing to remember */
  }
}

export function forgetRecent(path: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(recentFiles().filter((f) => f.path !== path)));
  } catch {
    /* ignore */
  }
}
