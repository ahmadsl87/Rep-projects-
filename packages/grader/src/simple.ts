/** Graders for multiple choice, classification, accounting-equation effects and numeric answers. */
import { formatMoney, type Minor } from '@ledgerlab/engine';
import { bad, info, ok, type Feedback, type Grade } from './types';

// ── Multiple choice ─────────────────────────────────────────────────

export interface Choice {
  id: string;
  text: string;
  /** Shown when this (wrong) choice is picked: why it is wrong. */
  feedback?: string;
}

export interface ChoiceQuestion {
  id: string;
  prompt: string;
  choices: Choice[];
  correct: string;
  /** Shown with the result: why the correct choice is right. */
  explain?: string;
}

export function gradeChoices(questions: readonly ChoiceQuestion[], answers: Readonly<Record<string, string | undefined>>): Grade {
  const feedback: Feedback[] = [];
  let score = 0;
  for (const q of questions) {
    const a = answers[q.id];
    const right = q.choices.find((c) => c.id === q.correct);
    if (a === undefined) {
      feedback.push(bad('CHOICE_BLANK', `Not answered.${q.explain ? ` ${q.explain}` : ''}`, q.id));
    } else if (a === q.correct) {
      score++;
      feedback.push(ok('CHOICE_OK', `Correct.${q.explain ? ` ${q.explain}` : ''}`, q.id));
    } else {
      const picked = q.choices.find((c) => c.id === a);
      feedback.push(bad('CHOICE_WRONG', [picked?.feedback, `The answer is “${right?.text ?? q.correct}”.`, q.explain].filter(Boolean).join(' '), q.id));
    }
  }
  return { score, maxScore: questions.length, correct: score === questions.length, feedback };
}

// ── Classification (sort items into categories) ─────────────────────

export interface ClassifyItem {
  id: string;
  text: string;
  correct: string;
  explain?: string;
}

export function gradeClassification(
  items: readonly ClassifyItem[],
  categories: readonly { id: string; label: string }[],
  answers: Readonly<Record<string, string | undefined>>,
): Grade {
  const label = (id: string | undefined) => categories.find((c) => c.id === id)?.label ?? 'nothing';
  const feedback: Feedback[] = [];
  let score = 0;
  for (const it of items) {
    const a = answers[it.id];
    if (a === it.correct) {
      score++;
      feedback.push(ok('CLASSIFY_OK', `${it.text}: ${label(it.correct)}.`, it.id));
    } else {
      const lead = a === undefined ? `${it.text}: not answered;` : `${it.text}: you chose ${label(a)};`;
      feedback.push(bad('CLASSIFY_WRONG', `${lead} the answer is ${label(it.correct)}.${it.explain ? ` ${it.explain}` : ''}`, it.id));
    }
  }
  return { score, maxScore: items.length, correct: score === items.length, feedback };
}

// ── Accounting-equation effects ─────────────────────────────────────

export interface EquationEffect {
  assets: Minor;
  liabilities: Minor;
  equity: Minor;
}

export interface EquationItem extends EquationEffect {
  id: string;
  text: string;
  explain?: string;
}

const COLS: (keyof EquationEffect)[] = ['assets', 'liabilities', 'equity'];
const COL_LABEL: Record<keyof EquationEffect, string> = { assets: 'Assets', liabilities: 'Liabilities', equity: 'Equity' };

/** One point per cell (assets, liabilities, equity) per transaction. */
export function gradeEquation(items: readonly EquationItem[], answers: Readonly<Record<string, Partial<EquationEffect> | undefined>>, format: (m: Minor) => string = (m) => formatMoney(m)): Grade {
  const signed = (m: Minor) => (m > 0 ? `+${format(m)}` : m < 0 ? `−${format(-m)}` : 'no change');
  const feedback: Feedback[] = [];
  let score = 0;
  items.forEach((it, i) => {
    const a = answers[it.id] ?? {};
    const wrong: string[] = [];
    for (const c of COLS) {
      const given = a[c] ?? 0;
      if (given === it[c]) score++;
      else wrong.push(`${COL_LABEL[c]} should show ${signed(it[c])} (you entered ${signed(given)})`);
    }
    if (wrong.length === 0) feedback.push(ok('EQ_OK', `Transaction ${i + 1}: correct.`, it.id));
    else {
      const ga = a.assets ?? 0;
      const gl = a.liabilities ?? 0;
      const ge = a.equity ?? 0;
      const unbalanced = ga !== gl + ge ? ' Your answer also breaks the equation: the change in assets must equal the change in liabilities plus the change in equity.' : '';
      feedback.push(bad('EQ_WRONG', `Transaction ${i + 1}: ${wrong.join('; ')}.${unbalanced}${it.explain ? ` ${it.explain}` : ''}`, it.id));
    }
  });
  return { score, maxScore: items.length * 3, correct: score === items.length * 3, feedback };
}

// ── Numeric answers ─────────────────────────────────────────────────

export interface NumericQuestion {
  id: string;
  label: string;
  /** In minor units for money; plain numbers otherwise. */
  answer: number;
  /** Absolute tolerance (default 0). */
  tolerance?: number;
  isMoney?: boolean;
  /** Recognized wrong answers and what they usually mean. */
  mistakes?: { value: number; message: string }[];
  explain?: string;
}

export function gradeNumeric(questions: readonly NumericQuestion[], answers: Readonly<Record<string, number | null | undefined>>, format: (m: Minor) => string = (m) => formatMoney(m)): Grade {
  const feedback: Feedback[] = [];
  let score = 0;
  for (const q of questions) {
    const show = (n: number) => (q.isMoney === false ? String(n) : format(n));
    const a = answers[q.id];
    if (a === null || a === undefined || Number.isNaN(a)) {
      feedback.push(bad('NUM_BLANK', `${q.label}: not answered. The answer is ${show(q.answer)}.${q.explain ? ` ${q.explain}` : ''}`, q.id));
    } else if (Math.abs(a - q.answer) <= (q.tolerance ?? 0)) {
      score++;
      feedback.push(ok('NUM_OK', `${q.label}: ${show(q.answer)} is correct.`, q.id));
    } else {
      const known = q.mistakes?.find((m) => Math.abs(m.value - a) <= (q.tolerance ?? 0));
      feedback.push(bad('NUM_WRONG', `${q.label}: you entered ${show(a)}; the answer is ${show(q.answer)}.${known ? ` ${known.message}` : ''}${q.explain ? ` ${q.explain}` : ''}`, q.id));
    }
  }
  if (questions.length > 1 && score > 0 && score < questions.length) feedback.unshift(info('NUM_PARTIAL', `${score} of ${questions.length} answers are right.`));
  return { score, maxScore: questions.length, correct: score === questions.length, feedback };
}
