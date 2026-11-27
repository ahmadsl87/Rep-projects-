/**
 * Journal-entry grading.
 *
 * Both the answer key and the student's entry are reduced to one net amount
 * per account (debit − credit). Line order and how amounts are split across
 * lines therefore never matter. Each difference is then diagnosed and
 * explained:
 *
 *   JE_UNBALANCED        debits ≠ credits (with the engine's hint)
 *   JE_SIDE_REVERSED     right account and amount, wrong side
 *   JE_WRONG_AMOUNT      right account and side, wrong amount (+ common-mistake message)
 *   JE_WRONG_ACCOUNT     another account of the same type used in place of the right one
 *   JE_WRONG_TYPE        an account of a different type used in place of the right one
 *   JE_MISSING_LINE      a required account is missing
 *   JE_EXTRA_LINE        an account that does not belong in the entry
 */
import { formatMoney, validateEntry, type Account, type Chart, type JournalLine, type Minor } from '@ledgerlab/engine';
import { bad, info, ok, type Feedback, type Grade } from './types';

export interface KeyLine {
  accountId: string;
  debit: Minor;
  credit: Minor;
  /** Why this line is needed. Shown when the student gets it wrong. */
  why?: string;
}

export interface CommonMistake {
  /** Account the mistaken amount appears on (any account if omitted). */
  accountId?: string;
  amount: Minor;
  message: string;
}

export interface JournalKey {
  lines: KeyLine[];
  commonMistakes?: CommonMistake[];
}

export interface GradeJournalOptions {
  format?: (amount: Minor) => string;
}

const TYPE_LABEL: Record<Account['type'], string> = { asset: 'an asset', liability: 'a liability', equity: 'an equity', revenue: 'a revenue', expense: 'an expense' };

function kindLabel(a: Account): string {
  if (a.subtype === 'dividends') return 'a dividends (equity) account';
  if (a.isContra) return `a contra ${a.type === 'asset' ? 'asset' : a.type === 'liability' ? 'liability' : a.type === 'revenue' ? 'revenue' : 'equity'} account`;
  return `${TYPE_LABEL[a.type]} account`;
}

const GROUP: Record<Account['type'], string> = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity accounts', revenue: 'Revenues', expense: 'Expenses' };

/** Explain, from the account's normal balance, why it belongs on `side` in this entry. */
export function sideReason(a: Account, side: 'debit' | 'credit'): string {
  const increases = a.normalBalance === side;
  const group = a.subtype === 'dividends' ? 'Dividends' : a.isContra ? `Contra ${a.type} accounts` : GROUP[a.type];
  return `${a.name} is ${kindLabel(a)}. ${group} ${increases ? 'increase' : 'decrease'} with ${side === 'debit' ? 'debits' : 'credits'}, and here ${a.name} ${increases ? 'goes up' : 'goes down'}.`;
}

function netByAccount(lines: readonly { accountId: string; debit: Minor; credit: Minor }[]): Map<string, Minor> {
  const m = new Map<string, Minor>();
  for (const l of lines) {
    if (!l.accountId) continue;
    m.set(l.accountId, (m.get(l.accountId) ?? 0) + (l.debit || 0) - (l.credit || 0));
  }
  for (const [k, v] of m) if (v === 0) m.delete(k);
  return m;
}

const sideOf = (net: Minor): 'debit' | 'credit' => (net > 0 ? 'debit' : 'credit');
const verbOf = (net: Minor): string => (net > 0 ? 'debited' : 'credited');

export function gradeJournalEntry(key: JournalKey, answer: readonly JournalLine[], chart: Chart, options: GradeJournalOptions = {}): Grade {
  const fmt = options.format ?? ((m: Minor) => formatMoney(m));
  const feedback: Feedback[] = [];
  const keyNet = netByAccount(key.lines);
  const ansNet = netByAccount(answer);
  const why = new Map(key.lines.filter((l) => l.why).map((l) => [l.accountId, l.why as string]));
  const name = (id: string) => chart.get(id)?.name ?? id;
  const withWhy = (msg: string, id: string) => (why.has(id) ? `${msg} ${why.get(id)}` : msg);
  const mistakeFor = (accountId: string, amount: Minor) =>
    key.commonMistakes?.find((m) => (m.accountId === undefined || m.accountId === accountId) && m.amount === amount)?.message;

  // Balance check first: it explains most beginner errors on its own.
  const usable = answer.filter((l) => l.accountId && (l.debit || l.credit));
  const v = validateEntry({ date: '2000-01-01', entryType: 'standard', lines: usable }, { chart, formatAmount: fmt });
  const unbalanced = v.errors.find((e) => e.code === 'JE_UNBALANCED' || e.code === 'JE_TOO_FEW_LINES');
  if (usable.length === 0) feedback.push(bad('JE_EMPTY', 'Enter the journal entry: at least one debit and one credit.'));
  else if (unbalanced) feedback.push(bad(unbalanced.code, unbalanced.message));

  let matched = 0;
  const unmatchedKey: string[] = [];
  const extras = new Map(ansNet);

  for (const [id, k] of keyNet) {
    const a = ansNet.get(id);
    if (a === undefined) {
      unmatchedKey.push(id);
      continue;
    }
    extras.delete(id);
    const account = chart.require(id);
    if (a === k) {
      matched++;
      feedback.push(ok('JE_LINE_OK', `${name(id)} ${verbOf(k)} ${fmt(Math.abs(k))}.`, id));
    } else if (a === -k) {
      feedback.push(bad('JE_SIDE_REVERSED', withWhy(`${name(id)} should be ${verbOf(k)}, not ${verbOf(a)}. ${sideReason(account, sideOf(k))}`, id), id));
    } else if (Math.sign(a) === Math.sign(k)) {
      const common = mistakeFor(id, Math.abs(a));
      feedback.push(
        bad('JE_WRONG_AMOUNT', withWhy(`${name(id)} is on the right side, but the amount should be ${fmt(Math.abs(k))}, not ${fmt(Math.abs(a))}.${common ? ` ${common}` : ''}`, id), id),
      );
    } else {
      feedback.push(bad('JE_SIDE_REVERSED', withWhy(`${name(id)} should be ${verbOf(k)} ${fmt(Math.abs(k))}. ${sideReason(account, sideOf(k))}`, id), id));
    }
  }

  // Pair each missing account with an extra one of the same net amount: a substitution.
  for (const id of unmatchedKey) {
    const k = keyNet.get(id) as Minor;
    const right = chart.require(id);
    const sub = [...extras].find(([, a]) => a === k) ?? [...extras].find(([, a]) => Math.sign(a) === Math.sign(k));
    if (sub) {
      const [wrongId, a] = sub;
      extras.delete(wrongId);
      const wrong = chart.get(wrongId);
      const amountNote = a === k ? '' : ` The amount should also be ${fmt(Math.abs(k))}.`;
      if (wrong && wrong.type === right.type) {
        feedback.push(bad('JE_WRONG_ACCOUNT', withWhy(`You used ${wrong.name} where this transaction calls for ${right.name}.${amountNote}`, id), id));
      } else {
        feedback.push(
          bad(
            'JE_WRONG_TYPE',
            withWhy(`You used ${wrong?.name ?? wrongId}, which is ${wrong ? kindLabel(wrong) : 'not in the chart'}, but this line needs ${right.name}, which is ${kindLabel(right)}.${amountNote}`, id),
            id,
          ),
        );
      }
    } else {
      feedback.push(bad('JE_MISSING_LINE', withWhy(`Missing: ${right.name} should be ${verbOf(k)} ${fmt(Math.abs(k))}.`, id), id));
    }
  }

  for (const [id] of extras) {
    feedback.push(bad('JE_EXTRA_LINE', `${name(id)} is not affected by this transaction, so it should not be in the entry.`, id));
  }

  const maxScore = keyNet.size;
  const score = Math.max(0, matched - 0.5 * extras.size);
  const correct = matched === maxScore && extras.size === 0 && !unbalanced && usable.length > 0;
  if (correct) feedback.unshift(ok('JE_CORRECT', 'Correct: every account, side and amount matches, and the entry balances.'));
  else if (!unbalanced && matched > 0 && matched < maxScore) feedback.unshift(info('JE_PARTIAL', `${matched} of ${maxScore} accounts are right.`));
  return { score, maxScore, correct, feedback };
}
