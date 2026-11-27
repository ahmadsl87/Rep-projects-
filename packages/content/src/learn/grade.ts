/** Grade a response to an exercise instance, and build the model answer. */
import { Chart, type Minor } from '@ledgerlab/engine';
import { combine, gradeChoices, gradeClassification, gradeEquation, gradeJournalEntry, gradeNumeric, info, type Grade } from '@ledgerlab/grader';
import { CHART_TEMPLATES, type ChartTemplateId } from '../coa/charts';
import type { ExerciseInstance, ExerciseResponse } from './types';

const charts = new Map<ChartTemplateId, Chart>();
export function chartFor(id: ChartTemplateId): Chart {
  let c = charts.get(id);
  if (!c) {
    c = Chart.from(CHART_TEMPLATES[id].accounts);
    charts.set(id, c);
  }
  return c;
}

export function gradeExercise(instance: ExerciseInstance, response: ExerciseResponse, format?: (m: Minor) => string): Grade {
  const spec = instance.spec;
  if (spec.kind !== response.kind) throw new TypeError(`Response kind ${response.kind} does not match exercise kind ${spec.kind}`);
  switch (spec.kind) {
    case 'choice':
      return gradeChoices(spec.questions, (response as Extract<ExerciseResponse, { kind: 'choice' }>).answers);
    case 'classify':
      return gradeClassification(spec.items, spec.categories, (response as Extract<ExerciseResponse, { kind: 'classify' }>).answers);
    case 'equation':
      return gradeEquation(spec.items, (response as Extract<ExerciseResponse, { kind: 'equation' }>).answers, format);
    case 'numeric':
      return gradeNumeric(spec.questions, (response as Extract<ExerciseResponse, { kind: 'numeric' }>).answers, format);
    case 'journal': {
      const chart = chartFor(spec.chartTemplate);
      const answers = (response as Extract<ExerciseResponse, { kind: 'journal' }>).answers;
      return combine(
        spec.entries.map((task, i) => {
          const g = gradeJournalEntry(task.key, answers[task.id] ?? [], chart, format ? { format } : {});
          return { ...g, feedback: [info('JE_HEADER', `Entry ${i + 1} (${task.date})`, task.id), ...g.feedback.map((f) => ({ ...f, target: task.id }))] };
        }),
      );
    }
  }
}

/** The fully correct response (used for "show solution" in guided practice, and in tests). */
export function modelAnswer(instance: ExerciseInstance): ExerciseResponse {
  const spec = instance.spec;
  switch (spec.kind) {
    case 'choice':
      return { kind: 'choice', answers: Object.fromEntries(spec.questions.map((q) => [q.id, q.correct])) };
    case 'classify':
      return { kind: 'classify', answers: Object.fromEntries(spec.items.map((i) => [i.id, i.correct])) };
    case 'equation':
      return { kind: 'equation', answers: Object.fromEntries(spec.items.map((i) => [i.id, { assets: i.assets, liabilities: i.liabilities, equity: i.equity }])) };
    case 'numeric':
      return { kind: 'numeric', answers: Object.fromEntries(spec.questions.map((q) => [q.id, q.answer])) };
    case 'journal':
      return { kind: 'journal', answers: Object.fromEntries(spec.entries.map((e) => [e.id, e.key.lines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit }))])) };
  }
}
