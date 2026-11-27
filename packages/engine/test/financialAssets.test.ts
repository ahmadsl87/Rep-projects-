import { describe, expect, it } from 'vitest';
import { agingAllowance, agingBucket, bankReconciliation, fairValueAdjustment, noteMaturity, pettyCashReplenishment, percentOfSales } from '../src';
import { $ } from './fixtures/chart';

describe('bank reconciliation (hand-computed)', () => {
  it('both sides agree at $9,240', () => {
    // Bank $8,900 + deposit in transit $1,200 − checks $640 and $220 = $9,240
    // Books $9,395 − service charge $25 − NSF $330 + interest $12 + note collected $200 − book error $12 = $9,240
    const r = bankReconciliation({
      bankBalance: $(8900),
      bookBalance: $(9395),
      depositsInTransit: [$(1200)],
      outstandingChecks: [$(640), $(220)],
      bookItems: [
        { kind: 'service_charge', amount: -$(25), description: 'Bank service charge' },
        { kind: 'nsf', amount: -$(330), description: 'NSF check from customer' },
        { kind: 'interest', amount: $(12), description: 'Interest earned' },
        { kind: 'collection', amount: $(200), description: 'Note collected by bank' },
        { kind: 'book_error', amount: -$(12), description: 'Check #104 recorded as $58 instead of $70' },
      ],
    });
    expect(r).toMatchObject({ adjustedBank: $(9240), adjustedBook: $(9240), balanced: true, difference: 0 });
  });
});

describe('petty cash', () => {
  it('replenishes to the fund and finds the shortage', () => {
    expect(pettyCashReplenishment({ fund: $(300), cashOnHand: $(42), receipts: [$(120), $(85), $(48)] })).toEqual({ replenish: $(258), shortOver: $(5) });
    expect(pettyCashReplenishment({ fund: $(300), cashOnHand: $(50), receipts: [$(252)] }).shortOver).toBe(-$(2)); // over
  });
});

describe('allowance method', () => {
  it('percentage of sales', () => {
    expect(percentOfSales($(400000), 150)).toBe($(6000));
  });
  it('aging: adjustment depends on the existing balance (credit or debit)', () => {
    const buckets = [
      { label: 'Current', amount: $(50000), rateBp: 100 },
      { label: '1–30', amount: $(12000), rateBp: 500 },
      { label: '31–60', amount: $(4000), rateBp: 2000 },
      { label: '>90', amount: $(1000), rateBp: 5000 },
    ];
    // Required: 500 + 600 + 800 + 500 = 2,400
    expect(agingAllowance(buckets, $(700))).toMatchObject({ required: $(2400), adjustment: $(1700) });
    expect(agingAllowance(buckets, -$(300)).adjustment).toBe($(2700)); // debit balance of $300
  });
  it('ages invoices into buckets', () => {
    expect(agingBucket('2026-03-31', '2026-03-31')).toBe(0);
    expect(agingBucket('2026-03-01', '2026-03-31')).toBe(1);
    expect(agingBucket('2026-01-15', '2026-03-31')).toBe(3);
    expect(agingBucket('2025-12-01', '2026-03-31')).toBe(4);
  });
});

describe('notes receivable', () => {
  it('90-day 8% note of $6,000: interest $120, maturity value $6,120', () => {
    expect(noteMaturity({ principal: $(6000), rateBp: 800, days: 90, issued: '2026-04-10' })).toEqual({ interest: $(120), maturityValue: $(6120), maturityDate: '2026-07-09' });
  });
});

describe('securities (current US GAAP)', () => {
  it('routes unrealized changes to net income or OCI', () => {
    expect(fairValueAdjustment({ carrying: $(10000), fairValue: $(10800), classification: 'equity' })).toEqual({ change: $(800), reportedIn: 'net_income' });
    expect(fairValueAdjustment({ carrying: $(10000), fairValue: $(9500), classification: 'afs_debt' })).toEqual({ change: -$(500), reportedIn: 'oci' });
    expect(fairValueAdjustment({ carrying: $(10000), fairValue: $(9500), classification: 'htm_debt' })).toEqual({ change: 0, reportedIn: 'none' });
  });
});
