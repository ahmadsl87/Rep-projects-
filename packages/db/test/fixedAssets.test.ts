import { cr, dr, trialBalance } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { fixedAssetsOf } from '../src';
import { $, newCompany } from './helpers';

async function setup() {
  const { file } = await newCompany({ template: 'service' });
  await file.post({ date: '2026-04-01', entryType: 'standard', memo: 'Bought a delivery van', lines: [dr('vehicles', $(50000)), cr('cash', $(50000))] });
  const fa = fixedAssetsOf(file);
  const van = await fa.add({ tag: 'V-1', name: 'Delivery van', assetAccountId: 'vehicles', accumAccountId: 'accum_dep_vehicles', expenseAccountId: 'depreciation_expense', cost: $(50000), salvage: $(5000), lifeYears: 5, method: 'straight_line', factor: null, totalUnits: null, inService: '2026-04-01' });
  return { file, fa, van };
}

describe('fixed-asset register (hand-computed)', () => {
  it('posts depreciation through a date, only once', async () => {
    const { file, fa } = await setup();
    expect((await fa.due('2026-12-31')).map((d) => d.amount)).toEqual([$(6750)]);
    const r = await fa.depreciateThrough('2026-12-31');
    expect(r.ok).toBe(true);
    expect((await fa.list())[0]).toMatchObject({ accumulated: $(6750), bookValue: $(43250), lastPosted: '2026-12-31' });
    expect(await fa.due('2026-12-31')).toEqual([]);
    const tb = trialBalance(await file.chart(), await file.entries(), { asOf: '2026-12-31', kind: 'adjusted' });
    expect(tb.rows.find((x) => x.account.id === 'accum_dep_vehicles')?.credit).toBe($(6750));
  });

  it('a voided depreciation entry no longer counts', async () => {
    const { file, fa } = await setup();
    const r = await fa.depreciateThrough('2026-06-30');
    if (!r.ok) throw new Error('not posted');
    await file.void(r.entries[0]!.id, { date: '2026-06-30', memo: 'test' });
    expect((await fa.list())[0]!.accumulated).toBe(0);
    expect((await fa.due('2026-06-30'))[0]!.amount).toBe($(2250));
  });

  it('disposal brings depreciation up to date and records the loss', async () => {
    const { file, fa, van } = await setup();
    await fa.depreciateThrough('2026-12-31');
    await file.addFiscalYear('2027-01-01');
    const r = await fa.dispose({ assetId: van.id, date: '2027-06-30', proceeds: $(38000), cashAccountId: 'cash', gainAccountId: 'gain_on_disposal', lossAccountId: 'loss_on_disposal' });
    expect(r.ok ? [] : r.errors).toEqual([]);
    if (!r.ok) return;
    expect(r.entries).toHaveLength(2);
    expect(r.entries[0]!.lines.find((l) => l.accountId === 'depreciation_expense')?.debit).toBe($(4500));
    const d = r.entries[1]!.lines;
    expect(d.find((l) => l.accountId === 'accum_dep_vehicles')?.debit).toBe($(11250));
    expect(d.find((l) => l.accountId === 'loss_on_disposal')?.debit).toBe($(750));
    expect(d.find((l) => l.accountId === 'vehicles')?.credit).toBe($(50000));
    expect((await fa.list())[0]!.disposedOn).toBe('2027-06-30');
    const again = await fa.dispose({ assetId: van.id, date: '2027-07-01', proceeds: 0, cashAccountId: 'cash', gainAccountId: 'gain_on_disposal', lossAccountId: 'loss_on_disposal' });
    expect(again.ok).toBe(false);
    void file;
  });

  it('units of output records depreciation from units produced', async () => {
    const { fa } = await setup();
    const m = await fa.add({ tag: 'M-1', name: 'Press', assetAccountId: 'equipment', accumAccountId: 'accum_dep_equipment', expenseAccountId: 'depreciation_expense', cost: $(50000), salvage: $(5000), lifeYears: 5, method: 'units_of_output', factor: null, totalUnits: 100000, inService: '2026-04-01' });
    const r = await fa.recordUnits(m.id, '2026-12-31', 18000);
    expect(r.ok && r.entries[0]!.lines[0]!.debit).toBe($(8100));
  });

  it('rejects bad estimates and accounts', async () => {
    const { fa } = await setup();
    await expect(fa.add({ tag: 'X', name: 'Bad', assetAccountId: 'cash', accumAccountId: 'accum_dep_vehicles', expenseAccountId: 'depreciation_expense', cost: $(100), salvage: 0, lifeYears: 3, method: 'straight_line', factor: null, totalUnits: null, inService: '2026-04-01' })).rejects.toThrow(/property, plant/);
    await expect(fa.add({ tag: 'Y', name: 'Bad', assetAccountId: 'vehicles', accumAccountId: 'accum_dep_vehicles', expenseAccountId: 'depreciation_expense', cost: $(100), salvage: $(100), lifeYears: 3, method: 'straight_line', factor: null, totalUnits: null, inService: '2026-04-01' })).rejects.toThrow(/Salvage/);
  });
});
