import type { ChartTemplateId } from '@ledgerlab/content';
import type { AppDatabase, CompanyFile, Industry, LegalForm } from '@ledgerlab/db';
import type { DraftEntry } from '@ledgerlab/engine';
import type { DocumentScript } from '@ledgerlab/db';

/** An open company. */
export interface Session {
  /** Unique per open (used to key cached queries). */
  id: string;
  file: CompanyFile;
  /** Shown in the title bar. */
  label: string;
  /** Path on disk (desktop) or undefined (browser preview, in memory). */
  path?: string;
  /** False in the browser preview: changes live only in this tab until downloaded. */
  persistent: boolean;
}

export interface NewCompanyOptions {
  name: string;
  template: ChartTemplateId;
  legalForm: LegalForm;
  industry: Industry;
  currency: 'USD' | 'LBP';
  firstFiscalYearStart: string;
  inventorySystem?: 'perpetual' | 'periodic';
  inventoryMethod?: 'fifo' | 'lifo' | 'wavg' | 'specific';
  /** Length of the first fiscal year in months (default 12). */
  fiscalYearMonths?: number;
  /** Set for practice-set companies, e.g. "ps:ps.service-month:1234". */
  exerciseRef?: string;
  /** Optional demo content: entries to post and entries to leave as drafts. */
  post?: readonly DraftEntry[];
  drafts?: readonly DraftEntry[];
  /** Optional demo documents (contacts, items, bills, invoices…) posted through the forms' services. */
  script?: DocumentScript;
}

export interface RecentFile {
  path: string;
  name: string;
  openedAt: string;
}

/**
 * What differs between the desktop app (Tauri + rusqlite, real files) and
 * the browser preview (sql.js in memory, upload/download).
 */
export interface Platform {
  kind: 'desktop' | 'browser';
  /** Returns null when the user cancels a dialog. */
  createCompany(options: NewCompanyOptions): Promise<Session | null>;
  openCompany(): Promise<Session | null>;
  openPath?(path: string): Promise<Session>;
  /** Write a backup copy; returns where it went, or null if cancelled. */
  backup(session: Session): Promise<string | null>;
  closeCompany(session: Session): Promise<void>;
  /** The learner's progress database (one per computer user). */
  openAppDatabase(): Promise<AppDatabase>;
  /** Save an export (.csv, .xlsx, .pdf, .llpack); returns the name or path, or null if cancelled. */
  saveFile(options: { defaultName: string; filterName: string; extension: string; data: Uint8Array }): Promise<string | null>;
  /** Pick and read a text file (.llpack or .csv); null if cancelled. */
  openTextFile(options: { filterName: string; extensions: string[] }): Promise<{ name: string; text: string } | null>;
}

export class OpenError extends Error {
  constructor(message: string, readonly problems: string[] = []) {
    super(message);
    this.name = 'OpenError';
  }
}
