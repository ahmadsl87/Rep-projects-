/**
 * Business documents → journal entries (merchandising, Module 6).
 *
 * Pure functions: the caller supplies amounts and inventory costs (from
 * `perpetual`), and gets back the journal lines, which is exactly what the
 * "Show me the entry" panel displays and what is posted.
 */
import type { JournalLine } from './journal';
import type { Minor } from './money';

export type InventorySystem = 'perpetual' | 'periodic';

/** Accounts the posting rules use (ids from the company's chart). */
export interface MerchAccounts {
  cash: string;
  receivable: string;
  payable: string;
  inventory: string;
  cogs: string;
  salesReturns: string;
  salesDiscounts: string;
  /** Periodic system accounts. */
  purchases?: string;
  purchaseReturns?: string;
  purchaseDiscounts?: string;
  freightIn?: string;
  /** Freight paid by the seller on FOB destination sales. */
  deliveryExpense?: string;
}

/** Combine lines on the same account and side, keeping first-seen order (debits first). */
export function mergeLines(lines: JournalLine[]): JournalLine[] {
  const out = new Map<string, JournalLine>();
  for (const l of lines) {
    if (l.debit === 0 && l.credit === 0) continue;
    const key = `${l.accountId}|${l.debit > 0 ? 'd' : 'c'}`;
    const prev = out.get(key);
    out.set(key, prev ? { ...prev, debit: prev.debit + l.debit, credit: prev.credit + l.credit } : { accountId: l.accountId, debit: l.debit, credit: l.credit });
  }
  const all = [...out.values()];
  return [...all.filter((l) => l.debit > 0), ...all.filter((l) => l.credit > 0)];
}

const need = (id: string | undefined, what: string): string => {
  if (!id) throw new RangeError(`The chart of accounts needs a ${what} account for this document.`);
  return id;
};
const dr = (accountId: string, amount: Minor): JournalLine => ({ accountId, debit: amount, credit: 0 });
const cr = (accountId: string, amount: Minor): JournalLine => ({ accountId, debit: 0, credit: amount });

export interface InvoiceLineInput {
  revenueAccountId: string;
  amount: Minor;
  /** Cost of the goods sold on this line (perpetual inventory items only). */
  cost?: Minor;
}

/** Sale on account. Perpetual: also record cost of goods sold. FOB destination: seller pays freight. */
export function invoiceEntry(a: MerchAccounts, system: InventorySystem, doc: { lines: InvoiceLineInput[]; freightOut?: Minor }): JournalLine[] {
  const total = doc.lines.reduce((s, l) => s + l.amount, 0);
  const cost = system === 'perpetual' ? doc.lines.reduce((s, l) => s + (l.cost ?? 0), 0) : 0;
  return mergeLines([
    dr(a.receivable, total),
    ...doc.lines.map((l) => cr(l.revenueAccountId, l.amount)),
    ...(cost > 0 ? [dr(a.cogs, cost), cr(a.inventory, cost)] : []),
    ...(doc.freightOut ? [dr(need(a.deliveryExpense, 'delivery (freight-out) expense'), doc.freightOut), cr(a.cash, doc.freightOut)] : []),
  ]);
}

export interface BillLineInput {
  /** True for merchandise; false for an expense or asset bought on account. */
  inventory: boolean;
  /** Account for non-inventory lines. */
  accountId?: string;
  amount: Minor;
}

/** Purchase on account. Freight (FOB shipping point) is part of the cost of the goods. */
export function billEntry(a: MerchAccounts, system: InventorySystem, doc: { lines: BillLineInput[]; freightIn?: Minor }): JournalLine[] {
  const merch = doc.lines.filter((l) => l.inventory).reduce((s, l) => s + l.amount, 0);
  const freight = doc.freightIn ?? 0;
  const other = doc.lines.filter((l) => !l.inventory);
  const total = merch + freight + other.reduce((s, l) => s + l.amount, 0);
  const merchLines =
    system === 'perpetual'
      ? [dr(a.inventory, merch + freight)]
      : [dr(need(a.purchases, 'Purchases'), merch), ...(freight ? [dr(need(a.freightIn, 'Freight-in'), freight)] : [])];
  return mergeLines([...merchLines, ...other.map((l) => dr(need(l.accountId, 'expense'), l.amount)), cr(a.payable, total)]);
}

/** Customer payment; a discount taken is recorded in Sales Discounts. */
export function receiptEntry(a: MerchAccounts, doc: { cash: Minor; discount?: Minor }): JournalLine[] {
  const d = doc.discount ?? 0;
  return mergeLines([dr(a.cash, doc.cash), ...(d ? [dr(a.salesDiscounts, d)] : []), cr(a.receivable, doc.cash + d)]);
}

/**
 * Payment to a vendor. Perpetual: the discount reduces the cost of the goods,
 * split between those still on hand (Inventory) and those already sold (COGS).
 * Periodic: the discount goes to Purchase Discounts.
 */
export function paymentEntry(
  a: MerchAccounts,
  system: InventorySystem,
  doc: { cash: Minor; discount?: Minor; discountOnHand?: Minor; discountSold?: Minor },
): JournalLine[] {
  const d = doc.discount ?? 0;
  const discountLines =
    d === 0
      ? []
      : system === 'perpetual'
        ? [cr(a.inventory, doc.discountOnHand ?? d), cr(a.cogs, doc.discountSold ?? 0)]
        : [cr(need(a.purchaseDiscounts, 'Purchase Discounts'), d)];
  return mergeLines([dr(a.payable, doc.cash + d), cr(a.cash, doc.cash), ...discountLines]);
}

/** Customer returns goods (credit memo). Perpetual: goods go back into stock at their cost. */
export function salesReturnEntry(a: MerchAccounts, system: InventorySystem, doc: { amount: Minor; cost?: Minor }): JournalLine[] {
  const cost = system === 'perpetual' ? (doc.cost ?? 0) : 0;
  return mergeLines([dr(a.salesReturns, doc.amount), cr(a.receivable, doc.amount), ...(cost ? [dr(a.inventory, cost), cr(a.cogs, cost)] : [])]);
}

/** Goods returned to a vendor (vendor credit). */
export function purchaseReturnEntry(a: MerchAccounts, system: InventorySystem, doc: { amount: Minor }): JournalLine[] {
  return mergeLines([dr(a.payable, doc.amount), cr(system === 'perpetual' ? a.inventory : need(a.purchaseReturns, 'Purchase Returns and Allowances'), doc.amount)]);
}

export interface PeriodicCogsInput {
  beginningInventory: Minor;
  endingInventory: Minor;
  purchases: Minor;
  purchaseReturns: Minor;
  purchaseDiscounts: Minor;
  freightIn: Minor;
}

/**
 * Periodic system, end of period: replace beginning inventory with the
 * counted ending inventory and move the purchase accounts into Cost of Goods
 * Sold. COGS = beginning + net purchases + freight-in − ending.
 */
export function periodicCogsEntry(a: MerchAccounts, p: PeriodicCogsInput): { cogs: Minor; lines: JournalLine[] } {
  const netPurchases = p.purchases - p.purchaseReturns - p.purchaseDiscounts;
  const cogs = p.beginningInventory + netPurchases + p.freightIn - p.endingInventory;
  const lines = mergeLines([
    dr(a.inventory, p.endingInventory),
    ...(p.purchaseReturns ? [dr(need(a.purchaseReturns, 'Purchase Returns and Allowances'), p.purchaseReturns)] : []),
    ...(p.purchaseDiscounts ? [dr(need(a.purchaseDiscounts, 'Purchase Discounts'), p.purchaseDiscounts)] : []),
    ...(cogs > 0 ? [dr(a.cogs, cogs)] : []),
    cr(a.inventory, p.beginningInventory),
    ...(p.purchases ? [cr(need(a.purchases, 'Purchases'), p.purchases)] : []),
    ...(p.freightIn ? [cr(need(a.freightIn, 'Freight-in'), p.freightIn)] : []),
    ...(cogs < 0 ? [cr(a.cogs, -cogs)] : []),
  ]);
  // Inventory is debited (ending) and credited (beginning): show both, as textbooks do.
  return { cogs, lines };
}
