/**
 * Desktop: company files on disk, opened by the Rust core (rusqlite).
 * Native open/save dialogs come from the Tauri dialog plugin.
 */
import { AppDatabase, TauriDriver } from '@ledgerlab/db';
import { invoke } from '@tauri-apps/api/core';
import { open as openDialog, save as saveDialog } from '@tauri-apps/plugin-dialog';
import { createInDriver, inspectAndOpen, newSessionId } from './common';
import { rememberRecent } from './recent';
import type { NewCompanyOptions, Platform, Session } from './types';

const FILTERS = [{ name: 'LedgerLab company file', extensions: ['llco'] }];
const driver = new TauriDriver((cmd, args) => invoke(cmd, args));

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

async function openAt(path: string): Promise<Session> {
  // Inspect read-only first, so a damaged or tampered file is never modified.
  await invoke('db_open', { path, readOnly: true });
  try {
    await inspectAndOpen(driver);
  } finally {
    await invoke('db_close');
  }
  await invoke('db_open', { path });
  const file = await inspectAndOpen(driver);
  const info = await file.company();
  rememberRecent({ path, name: info.name, openedAt: new Date().toISOString() });
  return { id: newSessionId(), file, label: info.name, path, persistent: true };
}

export const tauriPlatform: Platform = {
  kind: 'desktop',

  async createCompany(options: NewCompanyOptions) {
    const path = await saveDialog({ title: 'Create company file', defaultPath: `${options.name}.llco`, filters: FILTERS });
    if (!path) return null;
    await invoke('db_open', { path, create: true });
    const file = await createInDriver(driver, options);
    rememberRecent({ path, name: options.name, openedAt: new Date().toISOString() });
    return { id: newSessionId(), file, label: options.name, path, persistent: true };
  },

  async openCompany() {
    const path = await openDialog({ title: 'Open company file', multiple: false, directory: false, filters: FILTERS });
    if (!path || Array.isArray(path)) return null;
    return openAt(path);
  },

  openPath: openAt,

  async saveFile({ defaultName, filterName, extension, data }) {
    const path = await saveDialog({ title: 'Save', defaultPath: defaultName, filters: [{ name: filterName, extensions: [extension] }] });
    if (!path) return null;
    await invoke('write_export', { path, contents: Array.from(data) });
    return path;
  },

  async openTextFile({ filterName, extensions }) {
    const picked = await openDialog({ multiple: false, directory: false, filters: [{ name: filterName, extensions }] });
    const path = typeof picked === 'string' ? picked : null;
    if (!path) return null;
    const text = await invoke<string>('read_import', { path });
    return { name: path.split(/[\\/]/).pop() ?? path, text };
  },

  async backup(session) {
    const stamp = new Date().toISOString().slice(0, 10);
    const path = await saveDialog({ title: 'Back up company file', defaultPath: `${session.label} backup ${stamp}.llco`, filters: FILTERS });
    if (!path) return null;
    if (session.path && path === session.path) throw new Error('Choose a different file name. A backup cannot replace the open company file.');
    await session.file.backupTo(path);
    return baseName(path);
  },

  async closeCompany(session) {
    await session.file.close();
  },

  async openAppDatabase() {
    await invoke('app_db_open');
    return AppDatabase.open(new TauriDriver((cmd, args) => invoke(cmd, args), 'app'));
  },
};
