/**
 * Merchandising service: customers, vendors, items and business documents
 * (invoice, bill, receipt, payment, credit memo, vendor credit).
 *
 * `preview()` builds exactly the journal entry the document will post: the
 * "Show me the entry" panel calls it as the user types. `post()` runs the
 * same preview and then writes the document, its lines, payment applications,
 * inventory movements, the journal entry and an audit record in one
 * transaction.
 *
 * Rules (as in real accounting software):
 *  - inventory documents for an item must be entered in date order (no
 *    back-dating before that item's latest movement), so costs never change
 *    after posting;
 *  - posted documents cannot be edited; correct them with a credit memo or
 *    vendor credit;
 *  - discounts are not taken on freight (they apply to the merchandise share).
 */
import {
  addDays,
  allocate,
  billEntry,
  divRound,
  discountFor,
  errorIssue,
  formatMoney,
  invoiceEntry,
  parseTerms,
  paymentEntry,
  perpetual,
  purchaseReturnEntry,
  receiptEntry,
  salesReturnEntry,
  type Chart,
  type InventorySystem,
  type IsoDate,
  type Issue,
  type JournalLine,
  type MerchAccounts,
  type Minor,
  type Movement,
  type PostedEntry,
} from '@ledgerlab/engine';
import type { CompanyFile, CompanyInfo } from './companyFile';
import { CompanyFileError } from './companyFile';
import type { SqlStatement } from './driver';

export type ContactKind = 'customer' | 'vendor';

export interface Contact {
  id: string;
  kind: ContactKind;
  name: string;
  email: string | null;
  terms: string | null;
  isActive: boolean;
}

export interface Item {
  id: string;
  sku: string;
  name: string;
  kind: 'inventory' | 'service';
  salesPrice: Minor | null;
  revenueAccountId: string | null;
  isActive: boolean;
}

export type DocType = 'invoice' | 'bill' | 'receipt' | 'payment' | 'credit_memo' | 'vendor_credit';

interface Base {
  date: IsoDate;
  contactId: string;
  docNo?: string;
  memo?: string;
}

export type DocumentInput =
  | (Base & {
      type: 'invoice';
      terms?: string;
      lines: { itemId?: string; accountId?: string; description?: string; qty: number; unitPrice: Minor; lot?: string }[];
      /** FOB destination: the seller pays the carrier (Delivery Expense, paid in cash). */
      freightOut?: Minor;
    })
  | (Base & {
      type: 'bill';
      terms?: string;
      lines: { itemId?: string; accountId?: string; description?: string; qty: number; unitCost: Minor }[];
      /** FOB shipping point: the buyer pays freight, which is part of the cost of the goods. */
      freight?: Minor;
    })
  | (Base & { type: 'receipt' | 'payment'; applications: { docId: string; amount: Minor; takeDiscount?: boolean }[] })
  | (Base & { type: 'credit_memo' | 'vendor_credit'; sourceDocId: string; lines: { sourceLineId: string; qty: number }[] });

export interface PreviewLine {
  itemId: string | null;
  accountId: string | null;
  description: string | null;
  qty: number | null;
  unitPrice: Minor | null;
  amount: Minor;
  /** Inventory cost of the line (perpetual sales and returns). */
  cost: Minor | null;
  sourceLineId: string | null;
}

export interface DocumentPreview {
  ok: boolean;
  errors: Issue[];
  type: DocType;
  total: Minor;
  dueDate: IsoDate | null;
  journal: JournalLine[];
  lines: PreviewLine[];
  applications: { docId: string; amount: Minor; discount: Minor }[];
  /** Plain-language notes shown with the entry (costs used, discounts, freight). */
  notes: string[];
  /** @internal inventory movements to record */
  movements: { itemId: string; kind: Movement['kind']; qty: number | null; cost: Minor | null; lot: string | null; returnToVendor: boolean; lineIndex: number }[];
}

export interface MethodComparison {
  rows: { item: Item; qty: number; results: Record<'fifo' | 'lifo' | 'wavg', { cogs: Minor; ending: Minor }> }[];
  totals: Record<'fifo' | 'lifo' | 'wavg', { cogs: Minor; ending: Minor }>;
}

export interface OpenDocument {
  id: string;
  type: DocType;
  docNo: string;
  date: IsoDate;
  dueDate: IsoDate | null;
  contactId: string;
  terms: string | null;
  total: Minor;
  freight: Minor;
  applied: Minor;
  open: Minor;
}

export interface DocumentRecord {
  id: string;
  type: DocType;
  docNo: string;
  date: IsoDate;
  contactId: string;
  total: Minor;
  jeId: string;
  memo: string | null;
  lines: (PreviewLine & { id: string })[];
}

const PREFIX: Record<DocType, string> = { invoice: 'INV', bill: 'BILL', receipt: 'RCPT', payment: 'PMT', credit_memo: 'CM', vendor_credit: 'VC' };

/** Find the accounts the posting rules need, by role, subtype and name. */
export function merchAccounts(chart: Chart): { accounts: Partial<MerchAccounts>; missing: string[] } {
  const usable = chart.accounts.filter((a) => a.isActive && !a.isHeader);
  const find = (pred: (a: (typeof usable)[number]) => boolean) => usable.find(pred)?.id;
  const accounts: Partial<MerchAccounts> = {
    cash: chart.byRole('cash_default')?.id ?? find((a) => a.subtype === 'cash'),
    receivable: chart.byRole('ar_control')?.id ?? find((a) => a.subtype === 'current_receivable'),
    payable: chart.byRole('ap_control')?.id ?? find((a) => a.subtype === 'current_liability' && /Accounts Payable/i.test(a.name)),
    inventory: chart.byRole('inventory_control')?.id ?? find((a) => a.subtype === 'inventory'),
    cogs: find((a) => a.subtype === 'cogs' && /Cost of Goods Sold/i.test(a.name)) ?? find((a) => a.subtype === 'cogs' && !/Purchases|Freight/i.test(a.name)),
    salesReturns: find((a) => a.subtype === 'contra_revenue' && /Return/i.test(a.name)),
    salesDiscounts: find((a) => a.subtype === 'contra_revenue' && /Discount/i.test(a.name)),
    purchases: find((a) => a.subtype === 'cogs' && /^Purchases$/i.test(a.name)),
    purchaseReturns: find((a) => a.subtype === 'contra_cogs' && /Return/i.test(a.name)),
    purchaseDiscounts: find((a) => a.subtype === 'contra_cogs' && /Discount/i.test(a.name)),
    freightIn: find((a) => a.subtype === 'cogs' && /Freight/i.test(a.name)),
    deliveryExpense: find((a) => /Delivery|Freight-out/i.test(a.name) && a.type === 'expense'),
  };
  const required: (keyof MerchAccounts)[] = ['cash', 'receivable', 'payable', 'inventory', 'cogs', 'salesReturns', 'salesDiscounts'];
  return { accounts, missing: required.filter((k) => !accounts[k]) };
}

export class MerchService {
  constructor(private readonly file: CompanyFile) {}

  private get db() {
    return this.file.internals();
  }

  // ── Contacts and items ───────────────────────────────────────────

  async contacts(kind?: ContactKind): Promise<Contact[]> {
    const rows = await this.db.driver.query<{ id: string; kind: ContactKind; name: string; email: string | null; terms: string | null; is_active: number }>(
      `SELECT * FROM contacts ${kind ? 'WHERE kind = ?' : ''} ORDER BY name`,
      kind ? [kind] : [],
    );
    return rows.map((r) => ({ id: r.id, kind: r.kind, name: r.name, email: r.email, terms: r.terms, isActive: r.is_active === 1 }));
  }

  addContact(input: { kind: ContactKind; name: string; email?: string; terms?: string }): Promise<Contact> {
    return this.db.write(async () => {
      if (input.terms) parseTerms(input.terms); // validate
      const at = this.db.now();
      const c: Contact = { id: this.db.newId(), kind: input.kind, name: input.name.trim(), email: input.email?.trim() || null, terms: input.terms?.trim() || null, isActive: true };
      if (!c.name) throw new CompanyFileError('BAD_CONTACT', 'Enter a name.');
      const audit = this.db.auditWriter();
      await this.db.runBatch(
        [
          { sql: 'INSERT INTO contacts (id, kind, name, email, terms, created_at) VALUES (?, ?, ?, ?, ?, ?)', params: [c.id, c.kind, c.name, c.email, c.terms, at] },
          await audit.statement({ at, userName: this.db.user, action: 'contact_add', entity: 'contact', entityId: c.id, after: c }),
        ],
        audit,
      );
      return c;
    });
  }

  async items(): Promise<Item[]> {
    const rows = await this.db.driver.query<{ id: string; sku: string; name: string; kind: Item['kind']; sales_price_minor: number | null; revenue_account_id: string | null; is_active: number }>(
      'SELECT * FROM items ORDER BY sku',
    );
    return rows.map((r) => ({ id: r.id, sku: r.sku, name: r.name, kind: r.kind, salesPrice: r.sales_price_minor, revenueAccountId: r.revenue_account_id, isActive: r.is_active === 1 }));
  }

  addItem(input: { sku: string; name: string; kind: Item['kind']; salesPrice?: Minor; revenueAccountId?: string }): Promise<Item> {
    return this.db.write(async () => {
      const at = this.db.now();
      const item: Item = { id: this.db.newId(), sku: input.sku.trim(), name: input.name.trim(), kind: input.kind, salesPrice: input.salesPrice ?? null, revenueAccountId: input.revenueAccountId ?? null, isActive: true };
      if (!item.sku || !item.name) throw new CompanyFileError('BAD_ITEM', 'Enter an item number and a name.');
      const dup = await this.db.driver.query('SELECT 1 FROM items WHERE sku = ?', [item.sku]);
      if (dup.length) throw new CompanyFileError('DUPLICATE_SKU', `Item number ${item.sku} is already used.`);
      const audit = this.db.auditWriter();
      await this.db.runBatch(
        [
          {
            sql: 'INSERT INTO items (id, sku, name, kind, sales_price_minor, revenue_account_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            params: [item.id, item.sku, item.name, item.kind, item.salesPrice, item.revenueAccountId, at],
          },
          await audit.statement({ at, userName: this.db.user, action: 'item_add', entity: 'item', entityId: item.id, after: item }),
        ],
        audit,
      );
      return item;
    });
  }

  // ── Inventory ─────────────────────────────────────────────────────

  /** All movements of an item, as the engine's costing functions expect them. */
  async movements(itemId: string): Promise<{ movements: Movement[]; lastDate: IsoDate | null; raw: MovementRow[] }> {
    const raw = await this.db.driver.query<MovementRow>('SELECT * FROM inventory_movements WHERE item_id = ? ORDER BY seq', [itemId]);
    return { movements: raw.map(toMovement), lastDate: raw.at(-1)?.move_date ?? null, raw };
  }

  /** Quantity and (perpetual) cost on hand for every inventory item. */
  async onHand(): Promise<{ item: Item; qty: number; cost: Minor | null }[]> {
    const info = await this.file.company();
    const out = [];
    for (const item of (await this.items()).filter((i) => i.kind === 'inventory')) {
      const { movements, raw } = await this.movements(item.id);
      if (info.inventorySystem === 'perpetual') {
        const r = perpetual(info.inventoryMethod, movements);
        out.push({ item, qty: r.onHand.qty, cost: r.onHand.cost });
      } else {
        const qty = raw.reduce((s, m) => s + (m.kind === 'in' ? (m.qty ?? 0) : m.kind === 'out' ? -(m.qty ?? 0) : 0), 0);
        out.push({ item, qty, cost: null });
      }
    }
    return out;
  }

  /**
   * Module 8 what-if: cost of goods sold and ending inventory for each item
   * under FIFO, LIFO and moving average, from the company's own purchases,
   * sales, returns and discounts (perpetual system). Sales returns keep the
   * cost recorded when they were posted.
   */
  async methodComparison(): Promise<MethodComparison> {
    const docTypes = new Map((await this.db.driver.query<{ id: string; type: DocType }>('SELECT id, doc_type AS type FROM documents')).map((d) => [d.id, d.type]));
    const methods = ['fifo', 'lifo', 'wavg'] as const;
    const zero = () => ({ fifo: { cogs: 0, ending: 0 }, lifo: { cogs: 0, ending: 0 }, wavg: { cogs: 0, ending: 0 } });
    const rows: MethodComparison['rows'] = [];
    const totals = zero();
    for (const item of (await this.items()).filter((i) => i.kind === 'inventory')) {
      const { raw } = await this.movements(item.id);
      if (raw.length === 0) continue;
      const moves = raw.map(toMovement).map((m) => (m.kind === 'out' && !m.returnToVendor ? { id: m.id, kind: 'out' as const, qty: m.qty } : m));
      const salesReturnIds = new Set(raw.filter((r) => r.kind === 'in' && docTypes.get(r.document_id) === 'credit_memo').map((r) => r.lot_id ?? r.id));
      const results = zero();
      let qty = 0;
      for (const method of methods) {
        const res = perpetual(method, moves);
        let cogs = 0;
        for (const m of moves) {
          if (m.kind === 'out' && !m.returnToVendor) cogs += res.issued.get(m.id) ?? 0;
          if (m.kind === 'in' && salesReturnIds.has(m.id)) cogs -= m.cost;
          if (m.kind === 'cost_adjustment') cogs += res.adjustments.get(m.id)?.cogs ?? 0;
        }
        results[method] = { cogs, ending: res.onHand.cost };
        totals[method].cogs += cogs;
        totals[method].ending += res.onHand.cost;
        qty = res.onHand.qty;
      }
      rows.push({ item, qty, results });
    }
    return { rows, totals };
  }

  // ── Documents ─────────────────────────────────────────────────────

  async openDocuments(type: 'invoice' | 'bill', contactId?: string): Promise<OpenDocument[]> {
    const rows = await this.db.driver.query<{ id: string; doc_type: DocType; doc_no: string; doc_date: string; due_date: string | null; contact_id: string; terms: string | null; total_minor: number; freight_minor: number; applied: number }>(
      `SELECT d.*, COALESCE((SELECT SUM(a.amount_minor) FROM applications a WHERE a.target_doc_id = d.id), 0) AS applied
       FROM documents d WHERE d.doc_type = ? ${contactId ? 'AND d.contact_id = ?' : ''} ORDER BY d.doc_date, d.doc_no`,
      contactId ? [type, contactId] : [type],
    );
    return rows.map((r) => ({
      id: r.id,
      type: r.doc_type,
      docNo: r.doc_no,
      date: r.doc_date,
      dueDate: r.due_date,
      contactId: r.contact_id,
      terms: r.terms,
      total: r.total_minor,
      freight: r.freight_minor,
      applied: r.applied,
      open: r.total_minor - r.applied,
    }));
  }

  async documents(filter: { type?: DocType; contactId?: string } = {}): Promise<DocumentRecord[]> {
    const where: string[] = [];
    const params: string[] = [];
    if (filter.type) {
      where.push('doc_type = ?');
      params.push(filter.type);
    }
    if (filter.contactId) {
      where.push('contact_id = ?');
      params.push(filter.contactId);
    }
    const docs = await this.db.driver.query<{ id: string; doc_type: DocType; doc_no: string; doc_date: string; contact_id: string; total_minor: number; je_id: string; memo: string | null }>(
      `SELECT * FROM documents ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY doc_date, created_at`,
      params,
    );
    const out: DocumentRecord[] = [];
    for (const d of docs) {
      const lines = await this.db.driver.query<LineRow>('SELECT * FROM document_lines WHERE document_id = ? ORDER BY line_no', [d.id]);
      out.push({ id: d.id, type: d.doc_type, docNo: d.doc_no, date: d.doc_date, contactId: d.contact_id, total: d.total_minor, jeId: d.je_id, memo: d.memo, lines: lines.map(fromLineRow) });
    }
    return out;
  }

  /** Build the journal entry and all effects of a document without saving anything. */
  async preview(input: DocumentInput): Promise<DocumentPreview> {
    const info = await this.file.company();
    const chart = await this.file.chart();
    const { accounts, missing } = merchAccounts(chart);
    const result: DocumentPreview = { ok: false, errors: [], type: input.type, total: 0, dueDate: null, journal: [], lines: [], applications: [], notes: [], movements: [] };
    const fail = (message: string) => {
      result.errors.push(errorIssue('DB_REJECTED', message));
      return result;
    };
    const fmt = (m: Minor) => formatMoney(m, { currency: info.currency, minorUnits: info.minorUnits });
    if (missing.length) return fail(`The chart of accounts is missing accounts needed for documents: ${missing.join(', ')}. Use a merchandiser chart or add them.`);
    const A = accounts as MerchAccounts;
    const system: InventorySystem = info.inventorySystem;
    const contact = (await this.contacts()).find((c) => c.id === input.contactId);
    const wantKind: ContactKind = input.type === 'invoice' || input.type === 'receipt' || input.type === 'credit_memo' ? 'customer' : 'vendor';
    if (!contact || contact.kind !== wantKind) return fail(`Choose a ${wantKind}.`);
    const items = new Map((await this.items()).map((i) => [i.id, i]));
    const defaultRevenue = chart.accounts.find((a) => a.isActive && a.subtype === 'operating_revenue' && /Sales/i.test(a.name))?.id ?? chart.ofSubtype('operating_revenue')[0]?.id;

    // Per-item movement history plus this document's pending movements.
    const history = new Map<string, { movements: Movement[]; lastDate: IsoDate | null }>();
    const movementsFor = async (itemId: string) => {
      let h = history.get(itemId);
      if (!h) {
        const m = await this.movements(itemId);
        h = { movements: m.movements, lastDate: m.lastDate };
        history.set(itemId, h);
      }
      if (h.lastDate && input.date < h.lastDate) {
        throw new CompanyFileError('INVENTORY_DATE_ORDER', `${items.get(itemId)?.name ?? 'This item'} already has a transaction dated ${h.lastDate}. Inventory documents must be entered in date order, so costs never change after posting.`);
      }
      return h;
    };

    try {
      switch (input.type) {
        case 'invoice': {
          const terms = parseTerms(input.terms ?? contact.terms ?? 'n/30');
          if (input.lines.length === 0) return fail('Add at least one line.');
          const ruleLines = [];
          for (const [i, l] of input.lines.entries()) {
            if (!Number.isSafeInteger(l.qty) || l.qty <= 0) return fail(`Line ${i + 1}: enter a whole quantity greater than zero.`);
            const item = l.itemId ? items.get(l.itemId) : undefined;
            const revenueAccountId = item?.revenueAccountId ?? l.accountId ?? defaultRevenue;
            if (!revenueAccountId) return fail(`Line ${i + 1}: choose a revenue account.`);
            const amount = l.qty * l.unitPrice;
            let cost: Minor | null = null;
            if (item?.kind === 'inventory') {
              const h = await movementsFor(item.id);
              const id = `pending-out-${i}`;
              h.movements.push({ id, kind: 'out', qty: l.qty, ...(l.lot && { lot: l.lot }) });
              if (system === 'perpetual') {
                cost = perpetual(info.inventoryMethod, h.movements).issued.get(id) as Minor;
                result.notes.push(`${item.name}: ${l.qty} units cost ${fmt(cost)} (${info.inventoryMethod.toUpperCase()}).`);
              } else perpetualQtyCheck(h.movements);
              result.movements.push({ itemId: item.id, kind: 'out', qty: l.qty, cost, lot: l.lot ?? null, returnToVendor: false, lineIndex: i });
            }
            result.lines.push({ itemId: item?.id ?? null, accountId: revenueAccountId, description: l.description ?? item?.name ?? null, qty: l.qty, unitPrice: l.unitPrice, amount, cost, sourceLineId: null });
            ruleLines.push({ revenueAccountId, amount, ...(cost !== null && { cost }) });
          }
          result.total = ruleLines.reduce((s, l) => s + l.amount, 0);
          result.dueDate = addDays(input.date, terms.netDays);
          result.journal = invoiceEntry(A, system, { lines: ruleLines, ...(input.freightOut && { freightOut: input.freightOut }) });
          if (input.freightOut) result.notes.push(`FOB destination: the seller pays the ${fmt(input.freightOut)} freight (Delivery Expense).`);
          break;
        }
        case 'bill': {
          parseTerms(input.terms ?? contact.terms ?? 'n/30');
          if (input.lines.length === 0) return fail('Add at least one line.');
          const freight = input.freight ?? 0;
          const invIdx = input.lines.map((l, i) => (l.itemId && items.get(l.itemId)?.kind === 'inventory' ? i : -1)).filter((i) => i >= 0);
          if (freight && invIdx.length === 0) return fail('Freight can only be added to bills for merchandise.');
          const amounts = input.lines.map((l) => l.qty * l.unitCost);
          const shares = freight && invIdx.length ? allocate(freight, invIdx.map((i) => amounts[i] as number)) : [];
          for (const [i, l] of input.lines.entries()) {
            if (!Number.isSafeInteger(l.qty) || l.qty <= 0) return fail(`Line ${i + 1}: enter a whole quantity greater than zero.`);
            const item = l.itemId ? items.get(l.itemId) : undefined;
            const amount = amounts[i] as Minor;
            if (item?.kind === 'inventory') {
              await movementsFor(item.id);
              const freightShare = shares[invIdx.indexOf(i)] ?? 0;
              result.movements.push({ itemId: item.id, kind: 'in', qty: l.qty, cost: amount + freightShare, lot: null, returnToVendor: false, lineIndex: i });
              result.lines.push({ itemId: item.id, accountId: null, description: l.description ?? item.name, qty: l.qty, unitPrice: l.unitCost, amount, cost: amount + freightShare, sourceLineId: null });
            } else {
              if (!l.accountId) return fail(`Line ${i + 1}: choose an item or an account.`);
              result.lines.push({ itemId: null, accountId: l.accountId, description: l.description ?? null, qty: l.qty, unitPrice: l.unitCost, amount, cost: null, sourceLineId: null });
            }
          }
          result.total = amounts.reduce((s, a) => s + a, 0) + freight;
          result.dueDate = addDays(input.date, parseTerms(input.terms ?? contact.terms ?? 'n/30').netDays);
          result.journal = billEntry(A, system, {
            lines: result.lines.map((l) => ({ inventory: l.itemId !== null, ...(l.accountId && { accountId: l.accountId }), amount: l.amount })),
            ...(freight && { freightIn: freight }),
          });
          if (freight) result.notes.push(`FOB shipping point: the buyer pays the ${fmt(freight)} freight, ${system === 'perpetual' ? 'which is added to the cost of the merchandise' : 'recorded in Freight-in'}.`);
          break;
        }
        case 'receipt':
        case 'payment': {
          const targetType = input.type === 'receipt' ? 'invoice' : 'bill';
          const open = new Map((await this.openDocuments(targetType, contact.id)).map((d) => [d.id, d]));
          if (input.applications.length === 0) return fail(`Choose the ${targetType}s being paid.`);
          let cash = 0;
          let discount = 0;
          let discountOnHand = 0;
          let discountSold = 0;
          for (const app of input.applications) {
            const d = open.get(app.docId);
            if (!d) return fail(`That ${targetType} is not open for this ${wantKind}.`);
            if (!Number.isSafeInteger(app.amount) || app.amount <= 0 || app.amount > d.open) return fail(`${d.docNo}: the amount must be between 0 and the open balance of ${fmt(d.open)}.`);
            let disc = 0;
            if (app.takeDiscount && d.terms) {
              // No discount on freight: the discount applies to the merchandise share of the amount.
              const base = d.freight ? divRound(app.amount * (d.total - d.freight), d.total) : app.amount;
              disc = discountFor(base, d.date, input.date, parseTerms(d.terms));
              if (disc === 0) result.notes.push(`${d.docNo}: the discount period ended on ${addDays(d.date, parseTerms(d.terms).discountDays)}, so no discount applies.`);
              else result.notes.push(`${d.docNo}: ${parseTerms(d.terms).label}, paid within the discount period: discount ${fmt(disc)}.`);
            }
            if (disc && input.type === 'payment' && system === 'perpetual') {
              // The discount lowers the cost of the goods on this bill: split it between goods still on hand and goods sold.
              const lines = await this.db.driver.query<LineRow>('SELECT * FROM document_lines WHERE document_id = ? AND item_id IS NOT NULL ORDER BY line_no', [d.id]);
              const shares = allocate(disc, lines.map((l) => l.amount_minor));
              for (const [k, l] of lines.entries()) {
                const share = shares[k] as Minor;
                if (!share) continue;
                const h = await movementsFor(l.item_id as string);
                const id = `pending-adj-${d.id}-${k}`;
                h.movements.push({ id, kind: 'cost_adjustment', lot: l.id, amount: -share });
                const split = perpetual(info.inventoryMethod, h.movements).adjustments.get(id) as { inventory: Minor; cogs: Minor };
                discountOnHand += -split.inventory;
                discountSold += -split.cogs;
                result.movements.push({ itemId: l.item_id as string, kind: 'cost_adjustment', qty: null, cost: -share, lot: l.id, returnToVendor: false, lineIndex: -1 });
              }
              if (discountSold) result.notes.push(`Part of the discount (${fmt(discountSold)}) relates to goods already sold, so it reduces Cost of Goods Sold.`);
            }
            cash += app.amount - disc;
            discount += disc;
            result.applications.push({ docId: d.id, amount: app.amount, discount: disc });
          }
          result.total = cash;
          result.journal = input.type === 'receipt' ? receiptEntry(A, { cash, discount }) : paymentEntry(A, system, { cash, discount, discountOnHand, discountSold });
          break;
        }
        case 'credit_memo':
        case 'vendor_credit': {
          const sourceType = input.type === 'credit_memo' ? 'invoice' : 'bill';
          const src = (await this.openDocuments(sourceType, contact.id)).find((d) => d.id === input.sourceDocId);
          if (!src) return fail(`Choose the ${sourceType} the goods came from.`);
          const srcLines = await this.db.driver.query<LineRow>('SELECT * FROM document_lines WHERE document_id = ? ORDER BY line_no', [src.id]);
          const returnedRows = await this.db.driver.query<{ source_line_id: string; qty: number }>(
            'SELECT source_line_id, SUM(qty) AS qty FROM document_lines WHERE source_line_id IN (SELECT id FROM document_lines WHERE document_id = ?) GROUP BY source_line_id',
            [src.id],
          );
          const already = new Map(returnedRows.map((r) => [r.source_line_id, r.qty]));
          for (const [i, l] of input.lines.entries()) {
            const sl = srcLines.find((x) => x.id === l.sourceLineId);
            if (!sl || sl.qty === null || sl.unit_price_minor === null) return fail(`Line ${i + 1}: choose a line from ${src.docNo}.`);
            const left = sl.qty - (already.get(sl.id) ?? 0);
            if (!Number.isSafeInteger(l.qty) || l.qty <= 0 || l.qty > left) return fail(`Line ${i + 1}: you can return between 1 and ${left} units.`);
            const amount = l.qty * sl.unit_price_minor;
            let cost: Minor | null = null;
            if (sl.item_id && items.get(sl.item_id)?.kind === 'inventory') {
              const h = await movementsFor(sl.item_id);
              if (input.type === 'credit_memo') {
                // Goods come back at the cost they were sold for.
                cost = system === 'perpetual' && sl.cost_minor !== null ? divRound(sl.cost_minor * l.qty, sl.qty) : null;
                result.movements.push({ itemId: sl.item_id, kind: 'in', qty: l.qty, cost: cost ?? 0, lot: null, returnToVendor: false, lineIndex: i });
              } else {
                // Goods go back to the vendor at the invoice price; any freight stays with the goods kept.
                h.movements.push({ id: `pending-ret-${i}`, kind: 'out', qty: l.qty, lot: sl.id, cost: amount, returnToVendor: true });
                if (system === 'perpetual') perpetual(info.inventoryMethod, h.movements);
                else perpetualQtyCheck(h.movements);
                cost = amount;
                result.movements.push({ itemId: sl.item_id, kind: 'out', qty: l.qty, cost: amount, lot: sl.id, returnToVendor: true, lineIndex: i });
              }
            }
            result.lines.push({ itemId: sl.item_id, accountId: sl.account_id, description: sl.description, qty: l.qty, unitPrice: sl.unit_price_minor, amount, cost, sourceLineId: sl.id });
          }
          if (result.lines.length === 0) return fail('Choose at least one line to return.');
          result.total = result.lines.reduce((s, l) => s + l.amount, 0);
          if (result.total > src.open) return fail(`The credit (${fmt(result.total)}) is more than the open balance of ${src.docNo} (${fmt(src.open)}).`);
          result.applications.push({ docId: src.id, amount: result.total, discount: 0 });
          const cost = result.lines.reduce((s, l) => s + (l.cost ?? 0), 0);
          result.journal =
            input.type === 'credit_memo'
              ? salesReturnEntry(A, system, { amount: result.total, ...(cost && { cost }) })
              : purchaseReturnEntry(A, system, { amount: result.total });
          break;
        }
      }
    } catch (e) {
      return fail(e instanceof Error ? e.message : String(e));
    }
    result.ok = result.errors.length === 0;
    return result;
  }

  /** Post a document: everything in one transaction. */
  post(input: DocumentInput): Promise<{ ok: true; documentId: string; docNo: string; entry: PostedEntry; preview: DocumentPreview } | { ok: false; errors: Issue[] }> {
    return this.db.write(async () => {
      const p = await this.preview(input);
      if (!p.ok) return { ok: false as const, errors: p.errors };
      const draft = { date: input.date, entryType: 'standard' as const, memo: input.memo ?? `${PREFIX[input.type]} ${p.type.replace('_', ' ')}`, lines: p.journal, source: sourceOf(input.type) };
      const v = await this.file.validate(draft);
      if (!v.ok) return { ok: false as const, errors: v.errors };
      const docId = this.db.newId();
      const entryId = this.db.newId();
      const count = await this.db.driver.query<{ n: number }>('SELECT COUNT(*) AS n FROM documents WHERE doc_type = ?', [input.type]);
      const docNo = input.docNo?.trim() || `${PREFIX[input.type]}-${String((count[0]?.n ?? 0) + 1).padStart(4, '0')}`;
      const seqRow = await this.db.driver.query<{ n: number | null }>('SELECT MAX(seq) AS n FROM inventory_movements');
      let seq = (seqRow[0]?.n ?? 0) + 1;
      const lineIds = p.lines.map(() => this.db.newId());
      // Invoices and bills carry credit terms: the document's own, or the contact's default.
      const contactTerms = (await this.contacts()).find((c) => c.id === input.contactId)?.terms ?? null;
      const terms = input.type === 'invoice' || input.type === 'bill' ? (input.terms ?? contactTerms ?? 'n/30') : null;
      const freight = input.type === 'bill' ? (input.freight ?? 0) : 0;
      const r = await this.db.commit([{ id: entryId, draft: { ...draft, memo: `${docNo}${input.memo ? `: ${input.memo}` : ''}` }, insert: true }], async (audit, at) => {
        const s: SqlStatement[] = [
          {
            sql: `INSERT INTO documents (id, doc_type, doc_no, doc_date, contact_id, terms, due_date, freight_terms, freight_minor, total_minor, memo, je_id, created_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            params: [docId, input.type, docNo, input.date, input.contactId, terms, p.dueDate, freight ? 'fob_shipping' : null, freight, p.type === 'receipt' || p.type === 'payment' ? p.applications.reduce((x, a) => x + a.amount, 0) : p.total, input.memo ?? null, entryId, at],
          },
          ...p.lines.map((l, i) => ({
            sql: `INSERT INTO document_lines (id, document_id, line_no, item_id, account_id, description, qty, unit_price_minor, amount_minor, cost_minor, source_line_id)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            params: [lineIds[i] as string, docId, i + 1, l.itemId, l.accountId, l.description, l.qty, l.unitPrice, l.amount, l.cost, l.sourceLineId],
          })),
          ...p.applications.map((a) => ({
            sql: 'INSERT INTO applications (id, payment_doc_id, target_doc_id, amount_minor, discount_minor) VALUES (?, ?, ?, ?, ?)',
            params: [this.db.newId(), docId, a.docId, a.amount, a.discount],
          })),
          ...p.movements.map((m) => {
            // A receipt into stock becomes a lot named after its document line.
            const lot = m.kind === 'in' ? (lineIds[m.lineIndex] as string) : m.lot;
            return {
              sql: `INSERT INTO inventory_movements (id, seq, item_id, move_date, kind, qty, cost_minor, lot_id, return_to_vendor, document_id)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [this.db.newId(), seq++, m.itemId, input.date, m.kind, m.qty, m.cost, lot, m.returnToVendor ? 1 : 0, docId],
            };
          }),
          await audit.statement({ at, userName: this.db.user, action: 'document_post', entity: 'document', entityId: docId, after: { type: input.type, docNo, total: p.total } }),
        ];
        return s;
      });
      if (!r.ok) return { ok: false as const, errors: r.errors };
      return { ok: true as const, documentId: docId, docNo, entry: r.entries[0] as PostedEntry, preview: p };
    });
  }
}

interface MovementRow {
  id: string;
  seq: number;
  item_id: string;
  move_date: string;
  kind: Movement['kind'];
  qty: number | null;
  cost_minor: number | null;
  lot_id: string | null;
  return_to_vendor: number;
  document_id: string;
}

interface LineRow {
  id: string;
  document_id: string;
  line_no: number;
  item_id: string | null;
  account_id: string | null;
  description: string | null;
  qty: number | null;
  unit_price_minor: number | null;
  amount_minor: number;
  cost_minor: number | null;
  source_line_id: string | null;
}

function toMovement(r: MovementRow): Movement {
  if (r.kind === 'in') return { id: r.lot_id ?? r.id, kind: 'in', qty: r.qty ?? 0, cost: r.cost_minor ?? 0 };
  if (r.kind === 'cost_adjustment') return { id: r.id, kind: 'cost_adjustment', lot: r.lot_id ?? '', amount: r.cost_minor ?? 0 };
  return {
    id: r.id,
    kind: 'out',
    qty: r.qty ?? 0,
    ...(r.lot_id !== null && { lot: r.lot_id }),
    ...(r.return_to_vendor === 1 && { cost: r.cost_minor ?? 0, returnToVendor: true }),
  };
}

function fromLineRow(r: LineRow): PreviewLine & { id: string } {
  return { id: r.id, itemId: r.item_id, accountId: r.account_id, description: r.description, qty: r.qty, unitPrice: r.unit_price_minor, amount: r.amount_minor, cost: r.cost_minor, sourceLineId: r.source_line_id };
}

/** Periodic system: only check that quantities never go negative. */
function perpetualQtyCheck(movements: Movement[]): void {
  let qty = 0;
  for (const m of movements) {
    if (m.kind === 'in') qty += m.qty;
    else if (m.kind === 'out') {
      qty -= m.qty;
      if (qty < 0) throw new CompanyFileError('INSUFFICIENT_STOCK', `Only ${qty + m.qty} units are on hand.`);
    }
  }
}

function sourceOf(type: DocType): string {
  return type === 'invoice' || type === 'credit_memo' ? 'invoice' : type === 'bill' || type === 'vendor_credit' ? 'bill' : type === 'receipt' ? 'receipt' : 'payment';
}

export type { CompanyInfo };

const services = new WeakMap<CompanyFile, MerchService>();
/** The merchandising service for an open company file. */
export function merchOf(file: CompanyFile): MerchService {
  let s = services.get(file);
  if (!s) {
    s = new MerchService(file);
    services.set(file, s);
  }
  return s;
}
