/**
 * Demo company 2: "Summit Trail Outfitters, Inc.", an invented merchandising
 * corporation (perpetual system, FIFO). One month built from business
 * documents (bills, invoices, payments, receipts, a return) so the
 * subledgers, inventory and Module 8 cost-flow comparison have real data.
 * Expected figures are in docs/modules/M7-inventories.md and the db tests.
 */
import { cr, dr, type DraftEntry } from '@ledgerlab/engine';

const $ = (dollars: number): number => Math.round(dollars * 100);

/** One step of a document script. Contacts, items and documents are referred to by key. */
export type DemoStep =
  | { kind: 'entry'; entry: DraftEntry }
  | { kind: 'bill'; key: string; date: string; vendor: string; lines: { item: string; qty: number; unitCost: number }[]; freight?: number }
  | { kind: 'invoice'; key: string; date: string; customer: string; lines: { item: string; qty: number; unitPrice: number }[] }
  | { kind: 'payment' | 'receipt'; date: string; contact: string; doc: string; takeDiscount: boolean }
  | { kind: 'credit_memo'; date: string; contact: string; doc: string; line: number; qty: number };

export interface DemoScript {
  name: string;
  chartTemplate: 'merchandiser' | 'corporation';
  industry: 'merchandising';
  firstFiscalYearStart: string;
  inventorySystem: 'perpetual';
  inventoryMethod: 'fifo';
  contacts: { key: string; kind: 'customer' | 'vendor'; name: string; terms: string }[];
  items: { key: string; sku: string; name: string; salesPrice: number }[];
  steps: DemoStep[];
}

export const SUMMIT_TRAIL: DemoScript = {
  name: 'Summit Trail Outfitters, Inc.',
  chartTemplate: 'corporation',
  industry: 'merchandising',
  firstFiscalYearStart: '2026-01-01',
  inventorySystem: 'perpetual',
  inventoryMethod: 'fifo',
  contacts: [
    { key: 'ridgeway', kind: 'vendor', name: 'Ridgeway Gear Supply', terms: '2/10, n/30' },
    { key: 'northpeak', kind: 'vendor', name: 'Northpeak Apparel', terms: 'n/30' },
    { key: 'alpine', kind: 'customer', name: 'Alpine Hiking Club', terms: '1/10, n/30' },
    { key: 'lakeside', kind: 'customer', name: 'Lakeside Scout Troop', terms: 'n/30' },
  ],
  items: [
    { key: 'tent', sku: 'TENT-2P', name: 'Two-person tent', salesPrice: $(260) },
    { key: 'pack', sku: 'PACK-40', name: '40-litre backpack', salesPrice: $(140) },
    { key: 'boot', sku: 'BOOT-HK', name: 'Hiking boots', salesPrice: $(180) },
  ],
  steps: [
    { kind: 'entry', entry: { date: '2026-01-02', entryType: 'standard', memo: 'Issued common stock for cash', lines: [dr('cash', $(60000)), cr('common_stock', $(60000))] } },
    { kind: 'bill', key: 'b1', date: '2026-01-03', vendor: 'ridgeway', lines: [{ item: 'tent', qty: 20, unitCost: $(150) }, { item: 'pack', qty: 30, unitCost: $(70) }], freight: $(100) },
    { kind: 'bill', key: 'b2', date: '2026-01-08', vendor: 'northpeak', lines: [{ item: 'boot', qty: 25, unitCost: $(90) }] },
    { kind: 'invoice', key: 'i1', date: '2026-01-10', customer: 'alpine', lines: [{ item: 'tent', qty: 8, unitPrice: $(260) }, { item: 'pack', qty: 10, unitPrice: $(140) }] },
    { kind: 'payment', date: '2026-01-12', contact: 'ridgeway', doc: 'b1', takeDiscount: true },
    { kind: 'bill', key: 'b3', date: '2026-01-15', vendor: 'ridgeway', lines: [{ item: 'tent', qty: 15, unitCost: $(160) }, { item: 'pack', qty: 20, unitCost: $(75) }] },
    { kind: 'invoice', key: 'i2', date: '2026-01-18', customer: 'lakeside', lines: [{ item: 'tent', qty: 16, unitPrice: $(260) }, { item: 'boot', qty: 10, unitPrice: $(180) }] },
    { kind: 'receipt', date: '2026-01-19', contact: 'alpine', doc: 'i1', takeDiscount: true },
    { kind: 'credit_memo', date: '2026-01-22', contact: 'lakeside', doc: 'i2', line: 0, qty: 1 },
    { kind: 'invoice', key: 'i3', date: '2026-01-25', customer: 'alpine', lines: [{ item: 'pack', qty: 15, unitPrice: $(140) }, { item: 'boot', qty: 8, unitPrice: $(180) }] },
    { kind: 'entry', entry: { date: '2026-01-28', entryType: 'standard', memo: 'Paid January store rent', lines: [dr('rent_expense', $(2000)), cr('cash', $(2000))] } },
    { kind: 'entry', entry: { date: '2026-01-30', entryType: 'standard', memo: 'Paid sales staff wages', lines: [dr('wages_expense', $(3500)), cr('cash', $(3500))] } },
    { kind: 'payment', date: '2026-01-30', contact: 'northpeak', doc: 'b2', takeDiscount: false },
  ],
};
