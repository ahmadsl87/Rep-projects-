/**
 * Practice-set workspace inside a practice company file: the source
 * documents, the month-end data, and four checkpoints graded against the
 * student's own books. Checkpoint results are saved to the progress database.
 */
import { checkPracticeCheckpoint, type PracticeCheckpoint, type PracticeSet, type PracticeSetInstance } from '@ledgerlab/content';
import type { Grade } from '@ledgerlab/grader';
import { useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { formatDate, useMoney } from '../../lib/format';
import { useAppMutation, useLearnStats } from '../../session/AppData';
import { useLedgerData } from '../../session/queries';
import { Blocks } from '../learn/Blocks';

export type PracticeNav = 'journal' | 'adjust' | 'reports' | 'company';

export function PracticePage({ set, seed, onNavigate }: { set: PracticeSet; seed: number; onNavigate: (view: PracticeNav) => void }) {
  const inst = useMemo(() => set.build(seed), [set, seed]);
  const { data: stats } = useLearnStats();
  const passed = set.checkpoints.filter((cp) => (stats?.get(`${set.id}.${cp.id}`)?.best ?? 0) === 1).length;

  return (
    <div className="page">
      <div className="page-header">
        <div className="titles">
          <h1>{set.title}</h1>
          <p className="muted">{set.summary}</p>
        </div>
        <span className="spacer" />
        <span className="badge ok">{passed} of {set.checkpoints.length} checkpoints passed</span>
        <span className="muted small">Version {seed}</span>
      </div>
      <section className="card card-body"><Blocks blocks={inst.intro} /></section>
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><Icon name="journal" size={16} /><h2>December transactions</h2><span className="spacer" /><button className="btn btn-sm" onClick={() => onNavigate('journal')}>Open the journal</button></div>
          <ol className="ps-items card-body">
            {inst.transactions.map((t, i) => (
              <li key={i}><span className="ps-date">{formatDate(t.date).replace(', 2026', '')}</span><span>{t.text}</span></li>
            ))}
          </ol>
        </section>
        <section className="card">
          <div className="card-head"><Icon name="sparkle" size={16} /><h2>Month-end information</h2><span className="spacer" /><button className="btn btn-sm" onClick={() => onNavigate('adjust')}>Adjusting entries</button></div>
          <ol className="ps-items card-body">
            {inst.adjustments.map((a, i) => (
              <li key={i}><span className="ps-date">Dec 31</span><span>{a.text}</span></li>
            ))}
          </ol>
        </section>
      </div>
      <h2>Checkpoints</h2>
      {set.checkpoints.map((cp, i) => (
        <Checkpoint key={cp.id} set={set} inst={inst} cp={cp} n={i + 1} best={stats?.get(`${set.id}.${cp.id}`)?.best} onNavigate={onNavigate} />
      ))}
    </div>
  );
}

function Checkpoint({
  set,
  inst,
  cp,
  n,
  best,
  onNavigate,
}: {
  set: PracticeSet;
  inst: PracticeSetInstance;
  cp: PracticeCheckpoint;
  n: number;
  best: number | undefined;
  onNavigate: (view: PracticeNav) => void;
}) {
  const toast = useToast();
  const { fmt } = useMoney();
  const { data } = useLedgerData();
  const [answers, setAnswers] = useState<Record<string, number | null>>({});
  const [grade, setGrade] = useState<Grade | null>(null);
  const [showAll, setShowAll] = useState(false);
  const record = useAppMutation((db, g: Grade) =>
    db.recordAttempt({
      exerciseId: `${set.id}.${cp.id}`,
      moduleId: set.moduleId,
      stage: 'case',
      contentVersion: set.version,
      seed: inst.seed,
      response: cp.id === 'cp3' ? { answers } : { checkedAt: new Date().toISOString() },
      score: g.score,
      maxScore: g.maxScore,
      hintsUsed: 0,
      startedAt: new Date().toISOString(),
    }),
  );

  const check = async () => {
    if (!data) return;
    const g = checkPracticeCheckpoint(inst, cp.id, data, answers, (m) => fmt(m, { symbol: true }));
    setGrade(g);
    try {
      await record.mutateAsync(g);
    } catch (e) {
      toast(`Result not saved: ${e instanceof Error ? e.message : String(e)}`, 'error');
    }
  };

  const items = grade ? grade.feedback.filter((f) => showAll || f.status !== 'correct' || f.code === 'BAL_ALL_OK' || f.code === 'PS_CLOSED') : [];
  return (
    <section className={`card card-body stack checkpoint${best === 1 ? ' passed' : ''}`} aria-label={`Checkpoint ${n}`}>
      <div className="row">
        <h3>Checkpoint {n}: {cp.title}</h3>
        <span className="spacer" />
        {best !== undefined && <span className={`badge ${best === 1 ? 'ok' : 'closed'}`}>{best === 1 ? 'Passed' : `Best ${Math.round(best * 100)}%`}</span>}
      </div>
      <p className="muted small">{cp.instructions}</p>
      {cp.id === 'cp3' && (
        <div className="stack">
          <p className="small">Open <button className="btn btn-sm btn-ghost" onClick={() => onNavigate('reports')}>Reports</button> and copy these figures from your statements:</p>
          {inst.statementQuestions.map((q) => (
            <label key={q.id} className="numeric-row" style={{ maxWidth: 560 }}>
              <span>{q.label}</span>
              <MoneyInput allowNegative ariaLabel={q.label} value={answers[q.id] ?? 0} onChange={(m, ok) => setAnswers((a) => ({ ...a, [q.id]: ok ? m : null }))} />
            </label>
          ))}
        </div>
      )}
      {cp.id === 'cp4' && <p className="small">Close the year in <button className="btn btn-sm btn-ghost" onClick={() => onNavigate('company')}>Company → Periods & year-end</button>, then check.</p>}
      <div className="row">
        <button className="btn btn-primary" onClick={() => void check()} disabled={!data}>Check checkpoint {n}</button>
        {grade && <strong data-testid={`cp-result-${cp.id}`}>{grade.correct ? '✓ Passed' : `${grade.score} of ${grade.maxScore}`}</strong>}
        {grade && grade.feedback.some((f) => f.status === 'correct') && (
          <label className="check small"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> Show matching accounts too</label>
        )}
      </div>
      {items.length > 0 && (
        <ul className="issues">
          {items.map((f, i) => (
            <li key={i} className={`issue ${f.status === 'correct' ? 'ok' : f.status === 'incorrect' ? 'error' : 'warning'}`}>
              <Icon name={f.status === 'correct' ? 'check' : f.status === 'incorrect' ? 'alert' : 'info'} size={15} />
              <span className="issue-text">{f.message}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
