/**
 * Runs one exercise: builds the seeded instance, collects the answer, grades
 * it with instant explanations, and records the attempt. Guided practice
 * offers step-by-step hints and a model answer; case exercises do not.
 */
import { chartFor, gradeLocked, modelAnswer, randomSeed, type Exercise, type ExerciseInstance, type ExerciseResponse } from '@ledgerlab/content';
import type { Feedback, Grade } from '@ledgerlab/grader';
import { useMemo, useRef, useState } from 'react';
import { AccountPicker } from '../../components/AccountPicker';
import { Icon } from '../../components/Icon';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { formatDate, useMoney } from '../../lib/format';
import { MOD, useHotkey } from '../../lib/shortcuts';
import { useAppMutation, useLearnStats } from '../../session/AppData';
import { Blocks, Rich } from './Blocks';

type Answers = Record<string, unknown>;

/** Running an exercise as part of an instructor's assignment. */
export interface AssignmentRun {
  packId: string;
  assignmentId: string;
  title: string;
  seed: number;
  /** Answer keys locked: feedback says right/wrong only; no solution. */
  locked: boolean;
  /** null = unlimited. */
  attemptsLeft: number | null;
}

export function ExerciseRunner({ exercise, onBack, assignment, backLabel }: { exercise: Exercise; onBack: () => void; assignment?: AssignmentRun; backLabel?: string }) {
  const toast = useToast();
  const { fmt } = useMoney();
  const { data: stats } = useLearnStats();
  const [seed, setSeed] = useState(() => assignment?.seed ?? randomSeed());
  const instance = useMemo(() => exercise.build(seed), [exercise, seed]);
  const [answers, setAnswers] = useState<Answers>({});
  const [grade, setGrade] = useState<Grade | null>(null);
  const [hintsShown, setHintsShown] = useState(0);
  const [showingSolution, setShowingSolution] = useState(false);
  const startedAt = useRef(new Date().toISOString());
  const record = useAppMutation((db, a: Parameters<typeof db.recordAttempt>[0]) => db.recordAttempt(a));
  const guided = exercise.stage === 'guided';
  const best = stats?.get(exercise.id);

  const response = { kind: instance.spec.kind, answers } as ExerciseResponse;

  const outOfAttempts = assignment?.attemptsLeft !== undefined && assignment.attemptsLeft !== null && assignment.attemptsLeft <= 0;
  const check = async () => {
    if (outOfAttempts) return;
    const g = gradeLocked(instance, response, assignment?.locked ?? false, (m) => fmt(m, { symbol: true }));
    setGrade(g);
    if (showingSolution) return; // the model answer is not a real attempt
    try {
      await record.mutateAsync({
        exerciseId: exercise.id,
        moduleId: exercise.moduleId,
        stage: exercise.stage,
        contentVersion: exercise.version,
        seed,
        response,
        score: g.score,
        maxScore: g.maxScore,
        hintsUsed: hintsShown,
        startedAt: startedAt.current,
        ...(assignment && { packId: assignment.packId, assignmentId: assignment.assignmentId }),
      });
    } catch (e) {
      toast(`Your result could not be saved: ${e instanceof Error ? e.message : String(e)}`, 'error');
    }
  };

  const another = () => {
    setSeed(randomSeed());
    setAnswers({});
    setGrade(null);
    setHintsShown(0);
    setShowingSolution(false);
    startedAt.current = new Date().toISOString();
  };

  const showSolution = () => {
    setAnswers(modelAnswer(instance).answers as Answers);
    setShowingSolution(true);
    setGrade(null);
  };

  useHotkey({ code: 'Enter', mod: true, inInputs: true }, () => void check());

  const fbFor = (target: string): Feedback[] => grade?.feedback.filter((f) => f.target === target) ?? [];
  const set = (id: string, v: unknown) => {
    setAnswers((a) => ({ ...a, [id]: v }));
    if (grade) setGrade(null);
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="page-header">
        <div className="titles">
          <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ alignSelf: 'flex-start' }}>← {backLabel ?? 'Back to module'}</button>
          <h1>{exercise.title}</h1>
          <p className="muted">
            <span className={`badge ${guided ? 'adjusting' : 'closing'}`}>{guided ? 'Guided practice' : 'Case'}</span> {exercise.summary}
            {best && !assignment && <span className="small"> · best so far {Math.round(best.best * 100)}% ({best.attempts} attempt{best.attempts === 1 ? '' : 's'})</span>}
            {assignment && <span className="small"> · Assignment: {assignment.title}{assignment.attemptsLeft !== null ? ` · ${assignment.attemptsLeft} attempt${assignment.attemptsLeft === 1 ? '' : 's'} left` : ''}{assignment.locked ? ' · answer key locked' : ''}</span>}
          </p>
        </div>
      </div>

      <section className="card card-body stack">
        <Blocks blocks={instance.intro} />
        <SpecForm instance={instance} answers={answers} set={set} fbFor={fbFor} graded={grade !== null} />
      </section>

      {guided && instance.hints.length > 0 && (
        <section className="card card-body stack" aria-label="Hints">
          {instance.hints.slice(0, hintsShown).map((h, i) => (
            <div key={i} className="callout tip"><Icon name="sparkle" size={16} /><p><strong>Hint {i + 1}: </strong><Rich text={h} /></p></div>
          ))}
          <div className="row">
            {hintsShown < instance.hints.length ? (
              <button className="btn btn-sm" onClick={() => setHintsShown((n) => n + 1)}>Show hint {hintsShown + 1} of {instance.hints.length}</button>
            ) : (
              <span className="muted small">No more hints.</span>
            )}
          </div>
        </section>
      )}

      {grade && <Result grade={grade} practiceOnly={showingSolution} />}

      <div className="row wrap">
        <button className="btn btn-post" onClick={() => void check()} disabled={outOfAttempts}>
          <Icon name="check" size={16} /> {assignment ? 'Submit' : 'Check answers'} <kbd>{MOD}+↵</kbd>
        </button>
        {outOfAttempts && <span className="muted small">No attempts left for this assignment.</span>}
        {!assignment && <button className="btn" onClick={another}>Try another version</button>}
        {(guided || (assignment && !assignment.locked)) && grade && !grade.correct && !showingSolution && !(assignment?.locked) && <button className="btn btn-ghost" onClick={showSolution}>Show the solution</button>}
        <span className="spacer" />
        <span className="muted small">Version {seed}</span>
      </div>
    </div>
  );
}

function Result({ grade, practiceOnly }: { grade: Grade; practiceOnly: boolean }) {
  const pct = Math.round((grade.score / grade.maxScore) * 100);
  return (
    <section className={`card card-body result ${grade.correct ? 'ok' : 'partial'}`} aria-live="polite" data-testid="result">
      <div className="row">
        <Icon name={grade.correct ? 'check' : 'info'} size={20} />
        <strong>{grade.correct ? 'All correct!' : `Score: ${grade.score} of ${grade.maxScore} (${pct}%)`}</strong>
        {practiceOnly && <span className="muted small">(solution shown, not recorded)</span>}
      </div>
      {!grade.correct && <p className="muted small">Explanations appear next to each item above. Fix them and check again, or try another version.</p>}
    </section>
  );
}

function FeedbackList({ items }: { items: Feedback[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="issues fb">
      {items.map((f, i) => (
        <li key={i} className={`issue ${f.status === 'correct' ? 'ok' : f.status === 'incorrect' ? 'error' : 'warning'}`}>
          <Icon name={f.status === 'correct' ? 'check' : f.status === 'incorrect' ? 'alert' : 'info'} size={15} />
          <span className="issue-text">{f.message}</span>
        </li>
      ))}
    </ul>
  );
}

interface FormProps {
  instance: ExerciseInstance;
  answers: Answers;
  set: (id: string, v: unknown) => void;
  fbFor: (target: string) => Feedback[];
  graded: boolean;
}

function SpecForm(props: FormProps) {
  const spec = props.instance.spec;
  switch (spec.kind) {
    case 'choice':
      return (
        <ol className="ex-list">
          {spec.questions.map((q) => (
            <li key={q.id} className="ex-item">
              <fieldset>
                <legend><Rich text={q.prompt} /></legend>
                {q.choices.map((c) => (
                  <label key={c.id} className="check choice-row">
                    <input type="radio" name={q.id} checked={props.answers[q.id] === c.id} onChange={() => props.set(q.id, c.id)} />
                    <span>{c.text}</span>
                  </label>
                ))}
              </fieldset>
              <FeedbackList items={props.fbFor(q.id)} />
            </li>
          ))}
        </ol>
      );
    case 'classify':
      return (
        <ol className="ex-list">
          {spec.items.map((it) => (
            <li key={it.id} className="ex-item">
              <div className="classify-row">
                <span className="classify-text"><Rich text={it.text} /></span>
                <div className="segmented wrap" role="group" aria-label={it.text}>
                  {spec.categories.map((c) => (
                    <button key={c.id} aria-pressed={props.answers[it.id] === c.id} onClick={() => props.set(it.id, c.id)}>{c.label}</button>
                  ))}
                </div>
              </div>
              <FeedbackList items={props.fbFor(it.id)} />
            </li>
          ))}
        </ol>
      );
    case 'equation':
      return (
        <div className="table-wrap">
          <table className="grid eq-table">
            <thead><tr><th>Transaction</th><th className="num">Assets</th><th className="num">Liabilities</th><th className="num">Equity</th></tr></thead>
            <tbody>
              {spec.items.map((it, i) => {
                const a = (props.answers[it.id] ?? {}) as { assets?: number; liabilities?: number; equity?: number };
                const upd = (k: 'assets' | 'liabilities' | 'equity', v: number) => props.set(it.id, { ...a, [k]: v });
                const fb = props.fbFor(it.id);
                return (
                  <FragmentRow key={it.id} fb={fb}>
                    <td>{i + 1}. {it.text}</td>
                    {(['assets', 'liabilities', 'equity'] as const).map((k) => (
                      <td key={k} className="amount"><MoneyInput allowNegative placeholder="0" value={a[k] ?? 0} ariaLabel={`Transaction ${i + 1} ${k}`} onChange={(m) => upd(k, m)} /></td>
                    ))}
                  </FragmentRow>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">Type a minus sign for decreases, e.g. -500.</p>
        </div>
      );
    case 'numeric':
      return (
        <ol className="ex-list">
          {spec.questions.map((q) => (
            <li key={q.id} className="ex-item">
              <label className="numeric-row">
                <span>{q.label}</span>
                {q.isMoney === false ? (
                  <input
                    className="input num"
                    inputMode="decimal"
                    aria-label={q.label}
                    value={props.answers[q.id] === undefined || props.answers[q.id] === null ? '' : String(props.answers[q.id])}
                    onChange={(e) => props.set(q.id, e.target.value.trim() === '' ? null : Number(e.target.value))}
                  />
                ) : (
                  <MoneyInput allowNegative ariaLabel={q.label} value={(props.answers[q.id] as number | undefined) ?? 0} onChange={(m, ok) => props.set(q.id, ok ? m : null)} />
                )}
              </label>
              <FeedbackList items={props.fbFor(q.id)} />
            </li>
          ))}
        </ol>
      );
    case 'journal':
      return <JournalTasks {...props} />;
  }
}

function FragmentRow({ children, fb }: { children: React.ReactNode; fb: Feedback[] }) {
  return (
    <>
      <tr>{children}</tr>
      {fb.length > 0 && (
        <tr className="fb-row">
          <td colSpan={4}><FeedbackList items={fb} /></td>
        </tr>
      )}
    </>
  );
}

interface Line {
  accountId: string;
  debit: number;
  credit: number;
}

function JournalTasks({ instance, answers, set, fbFor }: FormProps) {
  const { fmt } = useMoney();
  if (instance.spec.kind !== 'journal') return null;
  const chart = chartFor(instance.spec.chartTemplate);
  return (
    <ol className="ex-list">
      {instance.spec.entries.map((task, n) => {
        const lines = (answers[task.id] as Line[] | undefined) ?? [{ accountId: '', debit: 0, credit: 0 }, { accountId: '', debit: 0, credit: 0 }];
        const upd = (i: number, patch: Partial<Line>) => set(task.id, lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
        const d = lines.reduce((s, l) => s + l.debit, 0);
        const c = lines.reduce((s, l) => s + l.credit, 0);
        return (
          <li key={task.id} className="ex-item" data-task={task.id}>
            <p><strong>{formatDate(task.date)}</strong>: <Rich text={task.prompt} /></p>
            <table className="grid je-lines">
              <thead><tr><th>Account</th><th className="num">Debit</th><th className="num">Credit</th><th /></tr></thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i}>
                    <td><AccountPicker chart={chart} value={l.accountId} onChange={(id) => upd(i, { accountId: id })} ariaLabel={`Entry ${n + 1} line ${i + 1} account`} /></td>
                    <td className="amount"><MoneyInput value={l.debit} ariaLabel={`Entry ${n + 1} line ${i + 1} debit`} onChange={(m) => upd(i, { debit: m, ...(m > 0 && { credit: 0 }) })} /></td>
                    <td className="amount"><MoneyInput value={l.credit} ariaLabel={`Entry ${n + 1} line ${i + 1} credit`} onChange={(m) => upd(i, { credit: m, ...(m > 0 && { debit: 0 }) })} /></td>
                    <td className="del">
                      <button className="btn btn-ghost btn-icon btn-sm" tabIndex={-1} aria-label={`Remove line ${i + 1}`} onClick={() => set(task.id, lines.length > 2 ? lines.filter((_, j) => j !== i) : lines.map((x, j) => (j === i ? { accountId: '', debit: 0, credit: 0 } : x)))}>
                        <Icon name="trash" size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td><button className="btn btn-sm" onClick={() => set(task.id, [...lines, { accountId: '', debit: 0, credit: 0 }])}><Icon name="plus" size={14} /> Add line</button></td>
                  <td className="num">{fmt(d)}</td>
                  <td className="num">{fmt(c)}</td>
                  <td className={d === c ? 'diff-ok' : 'diff-bad'}>{d === c ? (d > 0 ? '✓' : '') : '≠'}</td>
                </tr>
              </tfoot>
            </table>
            <FeedbackList items={fbFor(task.id).filter((f) => f.code !== 'JE_HEADER')} />
          </li>
        );
      })}
    </ol>
  );
}
