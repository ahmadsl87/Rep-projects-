/**
 * Compare a student's account balances with the expected ones (practice-set
 * checkpoints). Balances are debit-minus-credit in minor units. For each
 * account that is off, the feedback names the difference and lists the
 * transactions that affect that account, so the student knows where to look.
 */
import { formatMoney, type Chart, type Minor } from '@ledgerlab/engine';
import { bad, info, ok, type Feedback, type Grade } from './types';

export interface BalanceCheckOptions {
  /** Account id → descriptions of the transactions that affect it. */
  whereToLook?: ReadonlyMap<string, readonly string[]>;
  format?: (m: Minor) => string;
  /**
   * Show the expected amounts in the feedback (default true). Practice-set
   * checkpoints pass false: the student learns which accounts are off and on
   * which side, but cannot simply copy the answer.
   */
  revealExpected?: boolean;
}

export function describeBalance(net: Minor, fmt: (m: Minor) => string = (m) => formatMoney(m)): string {
  if (net === 0) return 'a zero balance';
  return `a ${net > 0 ? 'debit' : 'credit'} balance of ${fmt(Math.abs(net))}`;
}

export function gradeBalances(expected: ReadonlyMap<string, Minor>, actual: ReadonlyMap<string, Minor>, chart: Chart, options: BalanceCheckOptions = {}): Grade {
  const fmt = options.format ?? ((m: Minor) => formatMoney(m));
  const ids = new Set([...expected.keys(), ...actual.keys()].filter((id) => (expected.get(id) ?? 0) !== 0 || (actual.get(id) ?? 0) !== 0));
  const ordered = [...ids].sort((a, b) => (chart.get(a)?.code ?? a).localeCompare(chart.get(b)?.code ?? b, 'en', { numeric: true }));
  const feedback: Feedback[] = [];
  let score = 0;
  for (const id of ordered) {
    const e = expected.get(id) ?? 0;
    const a = actual.get(id) ?? 0;
    const name = chart.get(id)?.name ?? id;
    if (e === a) {
      score++;
      feedback.push(ok('BAL_OK', `${name}: ${describeBalance(e, fmt)}.`, id));
      continue;
    }
    const look = options.whereToLook?.get(id);
    const where = look && look.length ? ` Transactions that affect it: ${look.join('; ')}${look.at(-1)!.endsWith('…') ? '' : '.'}` : '';
    const reveal = options.revealExpected ?? true;
    const side = (n: Minor) => (n > 0 ? 'debit' : 'credit');
    if (e === 0) {
      feedback.push(bad('BAL_UNEXPECTED', `${name} should not have a balance at this point, but your books show ${describeBalance(a, fmt)}. An entry probably used this account by mistake.`, id));
    } else if (a === 0) {
      const should = reveal ? describeBalance(e, fmt) : `a ${side(e)} balance`;
      feedback.push(bad('BAL_MISSING', `${name} should have ${should}, but it has no balance in your books.${where}`, id));
    } else {
      const diff = a - e;
      const msg = reveal
        ? `${name} should have ${describeBalance(e, fmt)}; your books show ${describeBalance(a, fmt)} (${fmt(Math.abs(diff))} too much on the ${diff > 0 ? 'debit' : 'credit'} side).`
        : Math.sign(a) !== Math.sign(e)
          ? `${name} is on the wrong side: your books show ${describeBalance(a, fmt)}, but it should have a ${side(e)} balance.`
          : `${name} does not match: your books show ${describeBalance(a, fmt)}, which is too ${Math.abs(a) > Math.abs(e) ? 'high' : 'low'}.`;
      feedback.push(bad('BAL_WRONG', `${msg}${where}`, id));
    }
  }
  const maxScore = Math.max(1, ordered.length);
  const correct = score === ordered.length;
  feedback.unshift(correct ? ok('BAL_ALL_OK', `All ${ordered.length} account balances match.`) : info('BAL_SUMMARY', `${score} of ${ordered.length} account balances match.`));
  return { score, maxScore, correct, feedback };
}
