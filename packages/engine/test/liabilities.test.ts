import { describe, expect, it } from 'vitest';
import { annuityPayment, bondPrice, bondRetirement, bondSchedule, futureValue, installmentSchedule, payroll, presentValue, presentValueOfAnnuity } from '../src';

const $ = (d: number) => Math.round(d * 100);

describe('time value of money', () => {
  it('single amounts and annuities', () => {
    expect(presentValue($(10000), 0.1, 3)).toBe($(7513.15));
    expect(futureValue($(1000), 0.08, 5)).toBe($(1469.33));
    expect(presentValueOfAnnuity($(1000), 0.1, 5)).toBe($(3790.79));
    expect(annuityPayment($(20000), 0.08 / 12, 36)).toBe($(626.73));
  });
});

describe('bonds (hand-computed)', () => {
  const terms = { face: $(100000), statedBp: 800, years: 5, paymentsPerYear: 2 };
  it('issued at a discount: 8% bonds when the market rate is 10%', () => {
    const p = bondPrice({ ...terms, marketBp: 1000 });
    expect(p.price).toBe($(92278.27));
    expect(p.discount).toBe($(7721.73));
    const s = bondSchedule({ ...terms, marketBp: 1000 });
    expect(s[0]).toEqual({ period: 1, cashInterest: $(4000), interestExpense: $(4613.91), amortization: $(613.91), carrying: $(92892.18) });
    expect(s.at(-1)!.carrying).toBe($(100000));
    expect(s.reduce((x, r) => x + r.amortization, 0)).toBe(p.discount);
  });
  it('issued at a premium: market rate 6%', () => {
    const p = bondPrice({ ...terms, marketBp: 600 });
    expect(p.price).toBe($(108530.2));
    const s = bondSchedule({ ...terms, marketBp: 600 });
    expect(s[0]!.interestExpense).toBe($(3255.91));
    expect(s[0]!.amortization).toBe(-$(744.09));
    expect(s.at(-1)!.carrying).toBe($(100000));
  });
  it('straight-line amortization and early retirement', () => {
    const s = bondSchedule({ ...terms, marketBp: 1000 }, 'straight_line');
    expect(s[0]!.amortization).toBe($(772.17));
    expect(s.at(-1)!.carrying).toBe($(100000));
    expect(bondRetirement($(96000), $(98000))).toBe(-$(2000));
  });
});

describe('installment note and payroll', () => {
  it('installment note pays off exactly', () => {
    const s = installmentSchedule($(20000), 800, 3);
    expect(s[0]).toEqual({ period: 1, payment: $(626.73), interest: $(133.33), principal: $(493.4), balance: $(19506.6) });
    expect(s.at(-1)!.balance).toBe(0);
  });
  it('payroll with wage bases', () => {
    const p = payroll({ gross: $(2000), incomeTaxWithheld: $(240) });
    expect(p.employee).toEqual({ socialSecurity: $(124), medicare: $(29), incomeTax: $(240), other: 0, total: $(393) });
    expect(p.netPay).toBe($(1607));
    expect(p.employer).toEqual({ socialSecurity: $(124), medicare: $(29), futa: $(12), suta: $(108), total: $(273) });
    const late = payroll({ gross: $(2000), ytdBefore: $(6500), incomeTaxWithheld: $(240) });
    expect([late.employer.futa, late.employer.suta]).toEqual([$(3), $(27)]);
  });
});
