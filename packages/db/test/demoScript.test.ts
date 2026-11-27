import { SUMMIT_TRAIL } from '@ledgerlab/content';
import { cashFlowStatement, incomeStatement, trialBalance, Chart } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { merchOf, runDocumentScript } from '../src';
import { $, newCompany } from './helpers';

describe('demo company 2: Summit Trail Outfitters (hand-computed, see docs/modules/M7-inventories.md)', () => {
  it('posts the month and agrees with the hand calculation', async () => {
    const { file } = await newCompany({ template: 'corporation', industry: 'merchandising', inventorySystem: 'perpetual', inventoryMethod: 'fifo', name: SUMMIT_TRAIL.name });
    await runDocumentScript(file, SUMMIT_TRAIL);
    const onHand = await merchOf(file).onHand();
    const by = Object.fromEntries(onHand.map((r) => [r.item.sku, r]));
    expect([by['TENT-2P']!.qty, by['TENT-2P']!.cost]).toEqual([12, $(1912.46)]);
    expect([by['PACK-40']!.qty, by['PACK-40']!.cost]).toEqual([25, $(1849.86)]);
    expect([by['BOOT-HK']!.qty, by['BOOT-HK']!.cost]).toEqual([7, $(630)]);

    const data = await file.ledgerData();
    const tb = trialBalance(data.chart, data.entries, { asOf: '2026-01-31', kind: 'adjusted' });
    const bal = (id: string) => tb.rows.find((r) => r.account.id === id);
    expect(bal('merchandise_inventory')?.debit).toBe($(4392.32));
    expect(bal('cash')?.debit).toBe($(50597.2));
    expect(bal('accounts_receivable')?.debit).toBe($(9240));
    expect(bal('accounts_payable')?.credit).toBe($(3900));
    expect(bal('cogs')?.debit).toBe($(6855.68));
    const is = incomeStatement(data.chart, data.entries, { from: '2026-01-01', to: '2026-01-31' });
    expect(is.netIncome).toBe($(329.52));
    expect(data.chart).toBeInstanceOf(Chart);

    // The what-if comparison reproduces the books for the company's own method,
    // and the three methods always split the same goods between COGS and inventory.
    const cmp = await merchOf(file).methodComparison();
    expect(cmp.totals.fifo).toEqual({ cogs: $(6855.68), ending: $(4392.32) });
    for (const m of ['lifo', 'wavg'] as const) expect(cmp.totals[m].cogs + cmp.totals[m].ending).toBe($(6855.68 + 4392.32));
    // Rising tent costs ($150 then $160): LIFO charges more to cost of goods sold.
    const tent = cmp.rows.find((r) => r.item.sku === 'TENT-2P')!;
    expect(tent.results.lifo.cogs).toBeGreaterThan(tent.results.fifo.cogs);

    // Cash flows from real documents: operating = 50,597.20 − 60,000 stock = −9,402.80; no plug needed.
    const cf = cashFlowStatement(data.chart, data.entries, { from: '2026-01-01', to: '2026-01-31' });
    expect(cf.endingCash).toBe($(50597.2));
    expect(cf.operating.total).toBe(-$(9402.8));
    expect(cf.financing.total).toBe($(60000));
    expect(cf.otherNoncash).toBe(0);
  });
});
