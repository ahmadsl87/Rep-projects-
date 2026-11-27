import type { Platform } from './types';

export const isDesktop = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

/** Load only the platform in use, so the desktop bundle never loads sql.js and the browser never touches Tauri APIs. */
export async function loadPlatform(): Promise<Platform> {
  if (isDesktop()) return (await import('./tauri')).tauriPlatform;
  return (await import('./browser')).browserPlatform;
}

export * from './types';
