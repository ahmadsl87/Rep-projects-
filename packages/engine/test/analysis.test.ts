import { describe, expect, it } from 'vitest';
import { financialRatios, horizontal, vertical } from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $ } from './fixtures/chart';

describe('ratios: Cedar Lane January (hand-computed)', () => {
  const book = cedarLaneBook();
  const r = Object.fromEntries(financialRatios(book.chart, book.entries, { from: '2026-01-01', to: '2026-01-31' }).map((x) => [x.id, x]));
  it('liquidity and solvency', () => {
    expect(r.current!.value).toBe(7.9); // 22,450 ÷ 2,840
    expect(r.quick!.value).toBe(7.01); // (17,300 + 2,600) ÷ 2,840
    expect(r.wc!.value).toBe($(19610));
    expect(r.debt!.value).toBe(31.6); // 10,840 ÷ 34,250
    expect(r.tie!.value).toBe(101.25); // (4,010 + 40) ÷ 40
  });
  it('profitability uses ending balances when there is no beginning balance', () => {
    expect(r.pm!.value).toBe(45.1); // 4,010 ÷ 8,900
    expect(r.roa!.value).toBe(11.7); // 4,010 ÷ 34,250
    expect(r.roa!.endingOnly).toBe(true);
    expect(r.gm!.value).toBeNull(); // service company
    expect(r.invTurn!.value).toBeNull();
  });
  it('horizontal and vertical analysis', () => {
    expect(horizontal($(120000), $(100000))).toEqual({ change: $(20000), percent: 20 });
    expect(horizontal($(5000), 0).percent).toBeNull();
    expect(vertical($(4010), $(8900))).toBe(45.1);
  });
});
