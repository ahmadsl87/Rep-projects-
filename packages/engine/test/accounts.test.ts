import { describe, expect, it } from 'vitest';
import { Chart, ChartError, defineAccount, validateChart } from '../src';
import { fullChart, serviceChart } from './fixtures/chart';

describe('defineAccount', () => {
  it('derives type, normal balance and flags from the subtype', () => {
    const accum = defineAccount({ id: 'x', code: '1710', name: 'Accum Dep', subtype: 'contra_asset' });
    expect(accum).toMatchObject({ type: 'asset', normalBalance: 'credit', isContra: true, isTemporary: false });
    const div = defineAccount({ id: 'd', code: '3300', name: 'Dividends', subtype: 'dividends' });
    expect(div).toMatchObject({ type: 'equity', normalBalance: 'debit', isTemporary: true });
    const ret = defineAccount({ id: 'r', code: '4110', name: 'Returns', subtype: 'contra_revenue' });
    expect(ret).toMatchObject({ type: 'revenue', normalBalance: 'debit', isContra: true, isTemporary: true });
    expect(Object.isFrozen(ret)).toBe(true);
  });
  it('rejects unknown subtypes', () => {
    expect(() => defineAccount({ id: 'x', code: '1', name: 'x', subtype: 'nope' as never })).toThrow(RangeError);
  });
});

describe('Chart', () => {
  it('sorts by account number and supports lookups', () => {
    const chart = fullChart();
    expect(chart.accounts[0]?.code).toBe('1000');
    expect(chart.require('1010').name).toBe('Cash');
    expect(chart.getByCode('4110')?.subtype).toBe('contra_revenue');
    expect(chart.retainedEarnings().id).toBe('3200');
    expect(chart.incomeSummary()?.id).toBe('3900');
    expect(chart.contrasOf('1700').map((a) => a.id)).toEqual(['1710']);
    expect(() => chart.require('9999')).toThrow();
  });

  it('rejects duplicate numbers, duplicate roles and bad contra links', () => {
    const a = defineAccount({ id: 'a', code: '1010', name: 'Cash', subtype: 'cash' });
    const b = defineAccount({ id: 'b', code: '1010', name: 'Cash 2', subtype: 'cash' });
    expect(() => new Chart([a, b])).toThrow(ChartError);

    const re1 = defineAccount({ id: 'r1', code: '3200', name: 'RE', subtype: 'retained_earnings', systemRole: 'retained_earnings' });
    const re2 = defineAccount({ id: 'r2', code: '3201', name: 'RE2', subtype: 'retained_earnings', systemRole: 'retained_earnings' });
    expect(validateChart([re1, re2]).map((i) => i.code)).toContain('CHART_DUPLICATE_ROLE');

    const orphan = defineAccount({ id: 'c', code: '1710', name: 'Accum', subtype: 'contra_asset', contraOfId: 'missing' });
    expect(validateChart([orphan]).map((i) => i.code)).toContain('CHART_BAD_CONTRA_PARENT');

    const wrongRole = defineAccount({ id: 'w', code: '1010', name: 'Cash', subtype: 'ppe', systemRole: 'cash_default' });
    expect(validateChart([wrongRole]).map((i) => i.code)).toContain('CHART_ROLE_SUBTYPE_MISMATCH');
  });

  it('warns (but allows) an unusual normal balance', () => {
    const odd = defineAccount({ id: 'o', code: '1010', name: 'Cash', subtype: 'cash', normalBalance: 'credit' });
    const issues = validateChart([odd]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: 'CHART_NORMAL_BALANCE_UNUSUAL', severity: 'warning' });
    expect(() => new Chart([odd])).not.toThrow();
  });

  it('finds Retained Earnings by subtype when no role is set', () => {
    const chart = new Chart([defineAccount({ id: 're', code: '3200', name: 'RE', subtype: 'retained_earnings' })]);
    expect(chart.retainedEarnings().id).toBe('re');
    expect(serviceChart().accounts.length).toBeGreaterThan(10);
  });
});
