/**
 * Run a document script (a demo company) against a company file: add the
 * contacts and items, then post each step through the same services the
 * forms use, so the result is exactly what a user would get by hand.
 * The script shape matches DemoScript in @ledgerlab/content.
 */
import type { DraftEntry, Minor } from '@ledgerlab/engine';
import type { CompanyFile } from './companyFile';
import { merchOf } from './merch';

type Step =
  | { kind: 'entry'; entry: DraftEntry }
  | { kind: 'bill'; key: string; date: string; vendor: string; lines: { item: string; qty: number; unitCost: Minor }[]; freight?: Minor }
  | { kind: 'invoice'; key: string; date: string; customer: string; lines: { item: string; qty: number; unitPrice: Minor }[] }
  | { kind: 'payment' | 'receipt'; date: string; contact: string; doc: string; takeDiscount: boolean }
  | { kind: 'credit_memo'; date: string; contact: string; doc: string; line: number; qty: number };

export interface DocumentScript {
  contacts: readonly { key: string; kind: 'customer' | 'vendor'; name: string; terms: string }[];
  items: readonly { key: string; sku: string; name: string; salesPrice: Minor }[];
  steps: readonly Step[];
}

export async function runDocumentScript(file: CompanyFile, script: DocumentScript): Promise<void> {
  const merch = merchOf(file);
  const contacts = new Map<string, string>();
  const items = new Map<string, string>();
  const docs = new Map<string, string>();
  const need = (m: Map<string, string>, k: string) => {
    const v = m.get(k);
    if (!v) throw new Error(`Demo script refers to unknown key "${k}".`);
    return v;
  };
  for (const c of script.contacts) contacts.set(c.key, (await merch.addContact({ kind: c.kind, name: c.name, terms: c.terms })).id);
  for (const i of script.items) items.set(i.key, (await merch.addItem({ sku: i.sku, name: i.name, kind: 'inventory', salesPrice: i.salesPrice })).id);

  for (const [n, s] of script.steps.entries()) {
    let result;
    switch (s.kind) {
      case 'entry':
        result = await file.post(s.entry);
        break;
      case 'bill':
        result = await merch.post({ type: 'bill', date: s.date, contactId: need(contacts, s.vendor), lines: s.lines.map((l) => ({ itemId: need(items, l.item), qty: l.qty, unitCost: l.unitCost })), ...(s.freight !== undefined && { freight: s.freight }) });
        break;
      case 'invoice':
        result = await merch.post({ type: 'invoice', date: s.date, contactId: need(contacts, s.customer), lines: s.lines.map((l) => ({ itemId: need(items, l.item), qty: l.qty, unitPrice: l.unitPrice })) });
        break;
      case 'payment':
      case 'receipt': {
        const docId = need(docs, s.doc);
        const open = (await merch.openDocuments(s.kind === 'payment' ? 'bill' : 'invoice')).find((d) => d.id === docId);
        if (!open) throw new Error(`Demo step ${n + 1}: document ${s.doc} is not open.`);
        result = await merch.post({ type: s.kind, date: s.date, contactId: need(contacts, s.contact), applications: [{ docId, amount: open.open, takeDiscount: s.takeDiscount }] });
        break;
      }
      case 'credit_memo': {
        const source = (await merch.documents({ type: 'invoice' })).find((d) => d.id === need(docs, s.doc));
        const line = source?.lines.filter((l) => l.itemId)[s.line];
        if (!line) throw new Error(`Demo step ${n + 1}: no line ${s.line} on ${s.doc}.`);
        result = await merch.post({ type: 'credit_memo', date: s.date, contactId: need(contacts, s.contact), sourceDocId: source!.id, lines: [{ sourceLineId: line.id, qty: s.qty }] });
        break;
      }
    }
    if (!result.ok) throw new Error(`Demo step ${n + 1} (${s.kind}) failed: ${result.errors.map((e) => e.message).join(' ')}`);
    if ('documentId' in result && 'key' in s) docs.set(s.key, result.documentId);
  }
}
