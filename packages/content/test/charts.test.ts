import { Chart, validateChart, defineAccount } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { CHART_TEMPLATES } from '../src';

describe.each(Object.values(CHART_TEMPLATES))('chart template: $name', (template) => {
  const chart = Chart.from(template.accounts);

  it('is a valid chart with no warnings', () => {
    expect(validateChart(template.accounts.map(defineAccount))).toEqual([]);
  });

  it('has the accounts every company needs for posting and closing', () => {
    expect(chart.retainedEarnings().id).toBe('retained_earnings');
    expect(chart.incomeSummary()?.id).toBe('income_summary');
    expect(chart.byRole('cash_default')?.id).toBe('cash');
    expect(chart.byRole('ar_control')?.id).toBe('accounts_receivable');
    expect(chart.byRole('ap_control')?.id).toBe('accounts_payable');
  });

  it('keeps every account within its number range', () => {
    const ranges: Record<string, [number, number]> = {
      asset: [1000, 1999],
      liability: [2000, 2999],
      equity: [3000, 3999],
    };
    for (const acct of chart.accounts) {
      const n = Number(acct.code);
      const r = ranges[acct.type];
      if (r) expect(n >= r[0] && n <= r[1], `${acct.code} ${acct.name}`).toBe(true);
      // revenues in the 4000s; gains and other income may sit with other items in the 7000s
      if (acct.type === 'revenue') expect((n >= 4000 && n <= 4999) || (n >= 7000 && n <= 7999), `${acct.code} ${acct.name}`).toBe(true);
      if (acct.type === 'expense') expect(n >= 5000 && n <= 8999, `${acct.code} ${acct.name}`).toBe(true);
    }
  });

  it('gives every contra asset a parent so it nets on the balance sheet', () => {
    for (const acct of chart.ofSubtype('contra_asset', 'contra_liability')) {
      expect(acct.contraOfId, acct.name).toBeDefined();
    }
  });
});

describe('template differences', () => {
  it('service has no inventory; merchandiser and corporation do', () => {
    const has = (id: keyof typeof CHART_TEMPLATES, acct: string) => CHART_TEMPLATES[id].accounts.some((a) => a.id === acct);
    expect(has('service', 'merchandise_inventory')).toBe(false);
    expect(has('merchandiser', 'merchandise_inventory')).toBe(true);
    expect(has('merchandiser', 'treasury_stock')).toBe(false);
    expect(has('corporation', 'treasury_stock')).toBe(true);
    expect(has('corporation', 'discount_on_bonds')).toBe(true);
  });
});
