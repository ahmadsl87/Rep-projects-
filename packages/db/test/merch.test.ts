import { CHART_TEMPLATES } from '@ledgerlab/content';
import { incomeStatement, trialBalance } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { CompanyFile, DbError, merchOf } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';
import { $, testNow } from './helpers';

async function shop(system: 'perpetual' | 'periodic' = 'perpetual', method: 'fifo' | 'lifo' | 'wavg' | 'specific' = 'fifo') {
  const driver = new NodeSqliteDriver();
  const file = await CompanyFile.create(driver, {
    name: 'Brightside Bicycles',
    industry: 'merchandising',
    accounts: CHART_TEMPLATES.merchandiser.accounts,
    firstFiscalYearStart: '2026-01-01',
    inventorySystem: system,
    inventoryMethod: method,
    now: testNow,
  });
  await file.post({ date: '2026-03-01', entryType: 'standard', lines: [{ accountId: 'cash', debit: $(5000), credit: 0 }, { accountId: 'common_stock', debit: 0, credit: $(5000) }] });
  const m = merchOf(file);
  const vendor = await m.addContact({ kind: 'vendor', name: 'Gearworks Supply', terms: '2/10, n/30' });
  const customer = await m.addContact({ kind: 'customer', name: 'Trailhead Rentals', terms: '2/10, n/30' });
  const helmet = await m.addItem({ sku: 'HLM-01', name: 'Commuter helmet', kind: 'inventory', salesPrice: $(40) });
  return { file, driver, m, vendor, customer, helmet };
}

const tb = async (file: CompanyFile) => {
  const { chart, entries } = await file.ledgerData();
  return new Map(trialBalance(chart, entries, { asOf: '2026-12-31', kind: 'adjusted' }).rows.map((r) => [r.account.id, r.debit - r.credit]));
};

describe('merchandising documents (perpetual FIFO, same figures as the engine test)', () => {
  it('runs the purchase–sale cycle with returns and discounts', async () => {
    const { file, m, vendor, customer, helmet } = await shop();

    const prev = await m.preview({ type: 'bill', date: '2026-03-02', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 100, unitCost: $(20) }], freight: $(50) });
    expect(prev.ok).toBe(true);
    expect(prev.journal).toEqual([{ accountId: 'merchandise_inventory', debit: $(2050), credit: 0 }, { accountId: 'accounts_payable', debit: 0, credit: $(2050) }]);
    const bill = await m.post({ type: 'bill', date: '2026-03-02', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 100, unitCost: $(20) }], freight: $(50) });
    if (!bill.ok) throw new Error(bill.errors[0]?.message);
    expect(bill.docNo).toBe('BILL-0001');

    const billLine = (await m.documents({ type: 'bill' }))[0]!.lines[0]!;
    const vc = await m.post({ type: 'vendor_credit', date: '2026-03-04', contactId: vendor.id, sourceDocId: bill.documentId, lines: [{ sourceLineId: billLine.id, qty: 10 }] });
    expect(vc.ok && vc.entry.lines).toEqual([{ accountId: 'accounts_payable', debit: $(200), credit: 0 }, { accountId: 'merchandise_inventory', debit: 0, credit: $(200) }]);

    const open = (await m.openDocuments('bill'))[0]!;
    expect(open.open).toBe($(1850));
    const pay = await m.post({ type: 'payment', date: '2026-03-10', contactId: vendor.id, applications: [{ docId: open.id, amount: $(1850), takeDiscount: true }] });
    if (!pay.ok) throw new Error(pay.errors[0]?.message);
    // 2% of the merchandise share ($1,850 × 2,000/2,050 = $1,804.88 → discount $36.10); no discount on freight
    expect(pay.entry.lines).toEqual([
      { accountId: 'accounts_payable', debit: $(1850), credit: 0 },
      { accountId: 'cash', debit: 0, credit: $(1850) - 3610 },
      { accountId: 'merchandise_inventory', debit: 0, credit: 3610 },
    ]);
    expect((await m.openDocuments('bill'))[0]!.open).toBe(0);

    const inv = await m.post({ type: 'invoice', date: '2026-03-12', contactId: customer.id, lines: [{ itemId: helmet.id, qty: 50, unitPrice: $(40) }] });
    if (!inv.ok) throw new Error(inv.errors[0]?.message);
    const onHandCost = $(2050) - $(200) - 3610; // 90 units
    const saleCost = Math.round((onHandCost * 50) / 90);
    expect(inv.preview.lines[0]!.cost).toBe(saleCost);
    expect((await m.onHand())[0]).toMatchObject({ qty: 40, cost: onHandCost - saleCost });

    const invLine = (await m.documents({ type: 'invoice' }))[0]!.lines[0]!;
    const cm = await m.post({ type: 'credit_memo', date: '2026-03-14', contactId: customer.id, sourceDocId: inv.documentId, lines: [{ sourceLineId: invLine.id, qty: 5 }] });
    expect(cm.ok).toBe(true);
    expect((await m.onHand())[0]!.qty).toBe(45);

    const rc = await m.post({ type: 'receipt', date: '2026-03-20', contactId: customer.id, applications: [{ docId: inv.documentId, amount: $(1800), takeDiscount: true }] });
    expect(rc.ok && rc.entry.lines).toEqual([
      { accountId: 'cash', debit: $(1764), credit: 0 },
      { accountId: 'sales_discounts', debit: $(36), credit: 0 },
      { accountId: 'accounts_receivable', debit: 0, credit: $(1800) },
    ]);

    const balances = await tb(file);
    expect(balances.get('accounts_receivable') ?? 0).toBe(0);
    expect(balances.get('accounts_payable') ?? 0).toBe(0);
    const { chart, entries } = await file.ledgerData();
    const is = incomeStatement(chart, entries, { from: '2026-03-01', to: '2026-03-31' });
    expect(is.netRevenue).toBe($(2000) - $(200) - $(36));
    expect(balances.get('merchandise_inventory')).toBe((await m.onHand())[0]!.cost);
    expect(await file.verifyAuditChain()).toMatchObject({ ok: true });
  });

  it('refuses impossible documents with plain explanations', async () => {
    const { m, vendor, customer, helmet } = await shop();
    const tooMany = await m.preview({ type: 'invoice', date: '2026-03-05', contactId: customer.id, lines: [{ itemId: helmet.id, qty: 1, unitPrice: $(40) }] });
    expect(tooMany.ok).toBe(false);
    expect(tooMany.errors[0]?.message).toMatch(/Only 0 units are on hand/);
    const wrongContact = await m.preview({ type: 'invoice', date: '2026-03-05', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 1, unitPrice: 1 }] });
    expect(wrongContact.errors[0]?.message).toBe('Choose a customer.');
    await m.post({ type: 'bill', date: '2026-03-10', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 5, unitCost: $(20) }] });
    const backdated = await m.preview({ type: 'bill', date: '2026-03-09', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 5, unitCost: $(20) }] });
    expect(backdated.errors[0]?.message).toMatch(/date order/);
    const overpay = await m.preview({ type: 'payment', date: '2026-03-12', contactId: vendor.id, applications: [{ docId: (await m.openDocuments('bill'))[0]!.id, amount: $(500) }] });
    expect(overpay.errors[0]?.message).toMatch(/open balance of \$100\.00/);
    const late = await m.preview({ type: 'payment', date: '2026-03-25', contactId: vendor.id, applications: [{ docId: (await m.openDocuments('bill'))[0]!.id, amount: $(100), takeDiscount: true }] });
    expect(late.notes[0]).toMatch(/discount period ended on 2026-03-20/);
  });

  it('documents are immutable in the database', async () => {
    const { m, driver, vendor, helmet } = await shop();
    await m.post({ type: 'bill', date: '2026-03-10', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 5, unitCost: $(20) }] });
    const err = await driver.run('UPDATE documents SET total_minor = 1').catch((e: unknown) => e);
    expect((err as DbError).code).toBe('DOC_IMMUTABLE');
  });
});

describe('periodic system', () => {
  it('bills go to Purchases and Freight-in; sales record no cost; discounts to Purchase Discounts', async () => {
    const { file, m, vendor, customer, helmet } = await shop('periodic');
    const bill = await m.post({ type: 'bill', date: '2026-03-02', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 100, unitCost: $(20) }], freight: $(50) });
    expect(bill.ok && bill.entry.lines.map((l) => l.accountId)).toEqual(['purchases', 'freight_in', 'accounts_payable']);
    const inv = await m.post({ type: 'invoice', date: '2026-03-05', contactId: customer.id, lines: [{ itemId: helmet.id, qty: 30, unitPrice: $(40) }] });
    expect(inv.ok && inv.entry.lines.map((l) => l.accountId)).toEqual(['accounts_receivable', 'sales_revenue']);
    const pay = await m.post({ type: 'payment', date: '2026-03-10', contactId: vendor.id, applications: [{ docId: bill.ok ? bill.documentId : '', amount: $(2050), takeDiscount: true }] });
    expect(pay.ok && pay.entry.lines.map((l) => l.accountId)).toEqual(['accounts_payable', 'cash', 'purchase_discounts']);
    expect((await m.onHand())[0]).toMatchObject({ qty: 70, cost: null });
    expect((await tb(file)).get('purchase_discounts')).toBe(-$(40));
  });
});

describe('specific identification', () => {
  it('requires choosing the lot being sold', async () => {
    const { m, vendor, customer, helmet } = await shop('perpetual', 'specific');
    await m.post({ type: 'bill', date: '2026-03-02', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 5, unitCost: $(20) }] });
    await m.post({ type: 'bill', date: '2026-03-03', contactId: vendor.id, lines: [{ itemId: helmet.id, qty: 5, unitCost: $(24) }] });
    const noLot = await m.preview({ type: 'invoice', date: '2026-03-05', contactId: customer.id, lines: [{ itemId: helmet.id, qty: 1, unitPrice: $(40) }] });
    expect(noLot.errors[0]?.message).toMatch(/needs the lot/);
    const lot = (await m.documents({ type: 'bill' }))[1]!.lines[0]!.id;
    const ok = await m.preview({ type: 'invoice', date: '2026-03-05', contactId: customer.id, lines: [{ itemId: helmet.id, qty: 2, unitPrice: $(40), lot }] });
    expect(ok.lines[0]!.cost).toBe($(48));
  });
});
