import { describe, expect, it } from 'vitest';
import {
  billEntry,
  Book,
  Chart,
  cr,
  discountFor,
  dr,
  dueDate,
  incomeStatement,
  invoiceEntry,
  lowerOfCost,
  makeFiscalYear,
  parseTerms,
  paymentEntry,
  perpetual,
  periodic,
  periodicCogsEntry,
  purchaseReturnEntry,
  receiptEntry,
  salesReturnEntry,
  trialBalance,
  type MerchAccounts,
  type Movement,
} from '../src';
import { $ } from './fixtures/chart';

// Beginning 10 @ $8; buy 20 @ $9; sell 15; buy 10 @ $10; sell 18. Hand-computed below.
const MOVES: Movement[] = [
  { id: 'b', kind: 'in', qty: 10, cost: $(80) },
  { id: 'p1', kind: 'in', qty: 20, cost: $(180) },
  { id: 's1', kind: 'out', qty: 15 },
  { id: 'p2', kind: 'in', qty: 10, cost: $(100) },
  { id: 's2', kind: 'out', qty: 18 },
];

describe('perpetual costing (hand-computed)', () => {
  it('FIFO: COGS $290, ending 7 units $70', () => {
    const r = perpetual('fifo', MOVES);
    expect([r.issued.get('s1'), r.issued.get('s2')]).toEqual([$(125), $(165)]);
    expect(r.onHand).toEqual({ qty: 7, cost: $(70) });
  });
  it('LIFO: COGS $304, ending $56', () => {
    const r = perpetual('lifo', MOVES);
    expect([r.issued.get('s1'), r.issued.get('s2')]).toEqual([$(135), $(169)]);
    expect(r.onHand).toEqual({ qty: 7, cost: $(56) });
  });
  it('moving average: COGS $295.60, ending $64.40', () => {
    const r = perpetual('wavg', MOVES);
    expect([r.issued.get('s1'), r.issued.get('s2')]).toEqual([$(130), 16560]);
    expect(r.onHand).toEqual({ qty: 7, cost: 6440 });
  });
  it('specific identification needs the lot', () => {
    const r = perpetual('specific', [MOVES[0]!, MOVES[1]!, { id: 's', kind: 'out', qty: 4, lot: 'b' }]);
    expect(r.issued.get('s')).toBe($(32));
    expect(() => perpetual('specific', [MOVES[0]!, { id: 's', kind: 'out', qty: 1 }])).toThrow(/lot/);
  });
  it('refuses to issue more than is on hand', () => {
    expect(() => perpetual('fifo', [MOVES[0]!, { id: 'x', kind: 'out', qty: 11 }])).toThrow(/Only 10 units/);
  });
  it('total cost is conserved exactly (no lost cents)', () => {
    const odd: Movement[] = [{ id: 'a', kind: 'in', qty: 3, cost: 1000 }, { id: 'o1', kind: 'out', qty: 1 }, { id: 'o2', kind: 'out', qty: 1 }, { id: 'o3', kind: 'out', qty: 1 }];
    for (const m of ['fifo', 'lifo', 'wavg'] as const) {
      const r = perpetual(m, odd);
      expect([...r.issued.values()].reduce((s, x) => s + x, 0)).toBe(1000);
    }
  });
  it('a cost adjustment splits between goods on hand and goods sold', () => {
    const r = perpetual('fifo', [{ id: 'p', kind: 'in', qty: 10, cost: $(100) }, { id: 's', kind: 'out', qty: 4 }, { id: 'd', kind: 'cost_adjustment', lot: 'p', amount: -$(2) }]);
    expect(r.adjustments.get('d')).toEqual({ inventory: -120, cogs: -80 });
    expect(r.onHand.cost).toBe($(60) - 120);
  });
});

describe('periodic costing (same data, 7 units counted)', () => {
  const input = { beginning: [{ qty: 10, cost: $(80) }], purchases: [{ qty: 20, cost: $(180) }, { qty: 10, cost: $(100) }], endingUnits: 7 };
  it('FIFO $70 / LIFO $56 / weighted average $63', () => {
    expect(periodic('fifo', input)).toEqual({ unitsAvailable: 40, costAvailable: $(360), ending: $(70), cogs: $(290) });
    expect(periodic('lifo', input).ending).toBe($(56));
    expect(periodic('wavg', input)).toMatchObject({ ending: $(63), cogs: $(297) });
    expect(() => periodic('fifo', { ...input, endingUnits: 41 })).toThrow();
  });
  it('lower of cost or NRV', () => {
    expect(lowerOfCost($(70), $(60))).toEqual({ value: $(60), writeDown: $(10) });
    expect(lowerOfCost($(70), $(90))).toEqual({ value: $(70), writeDown: 0 });
  });
});

describe('credit terms', () => {
  it('parses and applies 2/10, n/30', () => {
    const t = parseTerms('2/10, n/30');
    expect(t).toMatchObject({ discountBp: 200, discountDays: 10, netDays: 30 });
    expect(dueDate('2026-03-05', t)).toBe('2026-04-04');
    expect(discountFor($(1800), '2026-03-05', '2026-03-15', t)).toBe($(36));
    expect(discountFor($(1800), '2026-03-05', '2026-03-16', t)).toBe(0);
    expect(parseTerms('n/30').discountBp).toBe(0);
    expect(() => parseTerms('whenever')).toThrow(/credit term/);
  });
});

const chart = Chart.from([
  { id: 'cash', code: '1010', name: 'Cash', subtype: 'cash' },
  { id: 'ar', code: '1200', name: 'Accounts Receivable', subtype: 'current_receivable' },
  { id: 'inv', code: '1400', name: 'Merchandise Inventory', subtype: 'inventory' },
  { id: 'ap', code: '2010', name: 'Accounts Payable', subtype: 'current_liability' },
  { id: 'stock', code: '3010', name: 'Common Stock', subtype: 'paid_in_capital' },
  { id: 're', code: '3200', name: 'Retained Earnings', subtype: 'retained_earnings' },
  { id: 'sales', code: '4100', name: 'Sales Revenue', subtype: 'operating_revenue' },
  { id: 'sret', code: '4110', name: 'Sales Returns and Allowances', subtype: 'contra_revenue' },
  { id: 'sdisc', code: '4120', name: 'Sales Discounts', subtype: 'contra_revenue' },
  { id: 'cogs', code: '5010', name: 'Cost of Goods Sold', subtype: 'cogs' },
  { id: 'purch', code: '5100', name: 'Purchases', subtype: 'cogs' },
  { id: 'pret', code: '5110', name: 'Purchase Returns and Allowances', subtype: 'contra_cogs' },
  { id: 'pdisc', code: '5120', name: 'Purchase Discounts', subtype: 'contra_cogs' },
  { id: 'fin', code: '5130', name: 'Freight-in', subtype: 'cogs' },
  { id: 'fout', code: '6110', name: 'Delivery Expense', subtype: 'operating_expense' },
]);
const A: MerchAccounts = { cash: 'cash', receivable: 'ar', payable: 'ap', inventory: 'inv', cogs: 'cogs', salesReturns: 'sret', salesDiscounts: 'sdisc', purchases: 'purch', purchaseReturns: 'pret', purchaseDiscounts: 'pdisc', freightIn: 'fin', deliveryExpense: 'fout' };

describe('document posting rules: a perpetual month (hand-computed)', () => {
  // Buy 100 units @ $20, 2/10 n/30, freight $50 (FOB shipping point) → return 10 → pay within 10 days
  // Sell 50 @ $40 → customer returns 5 → customer pays within 10 days.
  const book = new Book({ chart, fiscalYears: [makeFiscalYear('2026-01-01')] });
  const post = (date: string, lines: ReturnType<typeof billEntry>) => book.postOrThrow({ date, entryType: 'standard', lines });

  it('records the cycle and ends with the right gross profit', () => {
    post('2026-03-01', [dr('cash', $(5000)), cr('stock', $(5000))]);
    const bill = billEntry(A, 'perpetual', { lines: [{ inventory: true, amount: $(2000) }], freightIn: $(50) });
    expect(bill).toEqual([dr('inv', $(2050)), cr('ap', $(2050))]);
    post('2026-03-02', bill);

    let moves: Movement[] = [{ id: 'bill', kind: 'in', qty: 100, cost: $(2050) }];
    const ret = purchaseReturnEntry(A, 'perpetual', { amount: $(200) });
    expect(ret).toEqual([dr('ap', $(200)), cr('inv', $(200))]);
    post('2026-03-04', ret);
    moves.push({ id: 'pret', kind: 'out', qty: 10, lot: 'bill', cost: $(200), returnToVendor: true });

    const discount = discountFor($(1800), '2026-03-02', '2026-03-10', parseTerms('2/10, n/30'));
    expect(discount).toBe($(36));
    moves.push({ id: 'disc', kind: 'cost_adjustment', lot: 'bill', amount: -discount });
    const split = perpetual('fifo', moves).adjustments.get('disc')!;
    const pay = paymentEntry(A, 'perpetual', { cash: $(1850) - discount, discount, discountOnHand: -split.inventory, discountSold: -split.cogs });
    expect(pay).toEqual([dr('ap', $(1850)), cr('cash', $(1814)), cr('inv', $(36))]);
    post('2026-03-10', pay);

    moves.push({ id: 'sale', kind: 'out', qty: 50 });
    const saleCost = perpetual('fifo', moves).issued.get('sale')!;
    expect(saleCost).toBe(100778); // $1,814 × 50/90 = $1,007.777… → $1,007.78
    const inv = invoiceEntry(A, 'perpetual', { lines: [{ revenueAccountId: 'sales', amount: $(2000), cost: saleCost }] });
    expect(inv).toEqual([dr('ar', $(2000)), dr('cogs', saleCost), cr('sales', $(2000)), cr('inv', saleCost)]);
    post('2026-03-12', inv);

    const backCost = Math.round((saleCost * 5) / 50);
    post('2026-03-14', salesReturnEntry(A, 'perpetual', { amount: $(200), cost: backCost }));
    post('2026-03-20', receiptEntry(A, { cash: $(1800) - $(36), discount: $(36) }));

    const tb = trialBalance(chart, book.entries, { asOf: '2026-03-31', kind: 'adjusted' });
    expect(tb.isBalanced).toBe(true);
    const is = incomeStatement(chart, book.entries, { from: '2026-03-01', to: '2026-03-31' });
    expect(is.netRevenue).toBe($(2000) - $(200) - $(36));
    expect(is.costOfGoodsSold).toBe(saleCost - backCost);
    expect(is.grossProfit).toBe($(1764) - (saleCost - backCost));
    const invBal = tb.rows.find((r) => r.account.id === 'inv')!;
    expect(invBal.debit).toBe($(1814) - saleCost + backCost);
  });
});

describe('periodic posting rules', () => {
  it('bills go to Purchases and Freight-in; discounts and returns to contra accounts; COGS at period end', () => {
    expect(billEntry(A, 'periodic', { lines: [{ inventory: true, amount: $(2000) }], freightIn: $(50) })).toEqual([dr('purch', $(2000)), dr('fin', $(50)), cr('ap', $(2050))]);
    expect(purchaseReturnEntry(A, 'periodic', { amount: $(200) })).toEqual([dr('ap', $(200)), cr('pret', $(200))]);
    expect(paymentEntry(A, 'periodic', { cash: $(1814), discount: $(36) })).toEqual([dr('ap', $(1850)), cr('cash', $(1814)), cr('pdisc', $(36))]);
    expect(invoiceEntry(A, 'periodic', { lines: [{ revenueAccountId: 'sales', amount: $(2000), cost: 999 }] })).toEqual([dr('ar', $(2000)), cr('sales', $(2000))]);
    const r = periodicCogsEntry(A, { beginningInventory: $(500), endingInventory: $(900), purchases: $(2000), purchaseReturns: $(200), purchaseDiscounts: $(36), freightIn: $(50) });
    expect(r.cogs).toBe($(1414)); // 500 + (2000 − 200 − 36) + 50 − 900
    const d = r.lines.reduce((s, l) => s + l.debit, 0);
    expect(d).toBe(r.lines.reduce((s, l) => s + l.credit, 0));
    expect(r.lines.find((l) => l.accountId === 'cogs')).toEqual(dr('cogs', $(1414)));
  });
  it('contra-COGS accounts reduce cost of goods sold on the income statement and are closed', () => {
    const book = new Book({ chart, fiscalYears: [makeFiscalYear('2026-01-01')] });
    book.postOrThrow({ date: '2026-03-01', entryType: 'standard', lines: [dr('purch', $(1000)), cr('cash', $(1000))] });
    const r = book.post({ date: '2026-03-02', entryType: 'standard', lines: [dr('cash', $(50)), cr('pdisc', $(50))] });
    expect(r.ok && r.warnings).toEqual([]); // crediting a contra-COGS account is normal, not a warning
    const is = incomeStatement(chart, book.entries, { from: '2026-03-01', to: '2026-03-31' });
    expect(is.costOfGoodsSold).toBe($(950));
    book.closeFiscalYear('FY2026', { method: 'direct' }); // this test chart has no Income Summary
    expect(trialBalance(chart, book.entries, { asOf: '2026-12-31', kind: 'post_closing' }).temporaryAccountsWithBalance).toEqual([]);
  });
});

import { endingInventoryErrorEffects, inventoryTurnover } from '../src';

describe('inventory errors and turnover', () => {
  it('an overstated ending inventory reverses the next year', () => {
    const e = endingInventoryErrorEffects('overstated');
    expect(e.thisYear).toEqual({ endingInventory: 'overstated', cogs: 'understated', netIncome: 'overstated', retainedEarnings: 'overstated' });
    expect(e.nextYear).toEqual({ beginningInventory: 'overstated', cogs: 'overstated', netIncome: 'understated', retainedEarnings: 'no effect' });
  });
  it('turnover 6 times, about 60.8 days', () => {
    expect(inventoryTurnover($(300000), $(45000), $(55000))).toEqual({ turnover: 6, days: 60.8 });
  });
});
