/**
 * Assignments from an instructor: import a pack, see due dates and progress,
 * work each item (fixed version, attempt limit, locked answer keys), and
 * export a results CSV to hand in.
 */
import { customExercise, exerciseById, MODULES, readPack, resultsCsv, solutionsRevealed, unsealExercise, type Assignment, type AssignmentPack, type Exercise, type ResultRow } from '@ledgerlab/content';
import type { AttemptRecord } from '@ledgerlab/db';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Icon } from '../../components/Icon';
import { useToast } from '../../components/Toast';
import { formatDate } from '../../lib/format';
import { useAppDb, useAppMutation, useProfile } from '../../session/AppData';
import { useSession } from '../../session/SessionContext';

export const KNOWN_EXERCISES: ReadonlySet<string> = new Set(MODULES.flatMap((m) => m.exercises.map((e) => e.id)));

export interface LoadedPack {
  pack: AssignmentPack;
  exercises: Map<string, Exercise>;
}

/** Today as a local calendar date (YYYY-MM-DD). */
export const localToday = (): string => new Date().toLocaleDateString('en-CA');
const localDateOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA');

/** A stable per-student version when the instructor did not fix one. */
export function studentSeed(student: string, assignmentId: string, exerciseId: string): number {
  let h = 0x811c9dc5;
  for (const ch of `${student}|${assignmentId}|${exerciseId}`) h = Math.imul(h ^ (ch.codePointAt(0) as number), 0x01000193) >>> 0;
  return h % 2 ** 31;
}

export function usePacks() {
  const db = useAppDb();
  return useQuery({
    queryKey: ['app', 'packs'],
    enabled: db !== null,
    queryFn: async (): Promise<{ loaded: LoadedPack[]; problems: string[] }> => {
      const loaded: LoadedPack[] = [];
      const problems: string[] = [];
      for (const stored of await db!.packs()) {
        try {
          const pack = await readPack(stored.json, KNOWN_EXERCISES);
          const exercises = new Map<string, Exercise>();
          for (const rec of pack.customExercises) exercises.set(rec.id, customExercise(rec, await unsealExercise(pack.id, rec)));
          loaded.push({ pack, exercises });
        } catch (e) {
          problems.push(`${stored.title}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
      return { loaded, problems };
    },
  });
}

export function useAssignmentAttempts(packId: string) {
  const db = useAppDb();
  return useQuery({ queryKey: ['app', 'assignment-attempts', packId], enabled: db !== null, queryFn: () => db!.attempts({ packId }) });
}

export const exerciseIn = (lp: LoadedPack, id: string): Exercise | undefined => lp.exercises.get(id) ?? exerciseById(id);

export interface ItemStatus {
  exerciseId: string;
  exercise: Exercise | undefined;
  attempts: AttemptRecord[];
  best: AttemptRecord | null;
}

export function itemStatuses(lp: LoadedPack, a: Assignment, attempts: AttemptRecord[]): ItemStatus[] {
  return a.items.map((it) => {
    const mine = attempts.filter((x) => x.assignmentId === a.id && x.exerciseId === it.exerciseId);
    const best = mine.reduce<AttemptRecord | null>((b, x) => (!b || x.score / x.maxScore > b.score / b.maxScore ? x : b), null);
    return { exerciseId: it.exerciseId, exercise: exerciseIn(lp, it.exerciseId), attempts: mine, best };
  });
}

export function AssignmentsPanel({ onOpen }: { onOpen: (packId: string, assignmentId: string) => void }) {
  const toast = useToast();
  const { platform } = useSession();
  const { data } = usePacks();
  const { data: profile } = useProfile();
  const db = useAppDb();
  const save = useAppMutation((d, p: { id: string; title: string; json: string }) => d.savePack(p));
  const remove = useAppMutation((d, id: string) => d.removePack(id));
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const importPack = async () => {
    const f = await platform.openTextFile({ filterName: 'LedgerLab assignment pack', extensions: ['llpack'] });
    if (!f) return;
    try {
      const pack = await readPack(f.text, KNOWN_EXERCISES);
      await save.mutateAsync({ id: pack.id, title: pack.title, json: f.text });
      toast(`Imported “${pack.title}”: ${pack.assignments.length} assignment${pack.assignments.length === 1 ? '' : 's'}`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const exportResults = async () => {
    if (!db || !data || !profile) return;
    const rows: ResultRow[] = [];
    for (const lp of data.loaded) {
      const attempts = await db.attempts({ packId: lp.pack.id });
      for (const a of lp.pack.assignments) {
        for (const s of itemStatuses(lp, a, attempts)) {
          if (!s.best) continue;
          rows.push({
            packId: lp.pack.id,
            assignmentId: a.id,
            assignment: a.title,
            exerciseId: s.exerciseId,
            student: profile.displayName,
            studentId: profile.studentId ?? '',
            bestScore: s.best.score,
            maxScore: s.best.maxScore,
            attempts: s.attempts.length,
            lastSubmitted: s.attempts.at(-1)!.submittedAt,
            late: localDateOf(s.best.submittedAt) > a.dueDate,
          });
        }
      }
    }
    if (rows.length === 0) {
      toast('There are no assignment results to export yet.', 'error');
      return;
    }
    const csv = await resultsCsv(rows);
    const name = `${profile.displayName} results ${localToday()}.csv`.replace(/[^\p{L}\p{N} _.-]+/gu, '');
    const where = await platform.saveFile({ defaultName: name, filterName: 'CSV file', extension: 'csv', data: new TextEncoder().encode(`﻿${csv}`) });
    if (where) toast(`Results saved to ${where}. Hand this file in to your instructor.`);
  };

  const today = localToday();
  const loaded = data?.loaded ?? [];
  return (
    <section className="card card-body stack" aria-label="Assignments">
      <div className="row wrap">
        <Icon name="journal" size={20} />
        <h2 style={{ margin: 0 }}>Assignments</h2>
        <span className="spacer" />
        <button className="btn btn-sm" onClick={() => void importPack()}><Icon name="folder" size={14} /> Import assignment pack</button>
        {loaded.length > 0 && <button className="btn btn-sm" onClick={() => void exportResults()}>Export my results (CSV)</button>}
      </div>
      {data?.problems.map((p) => <p key={p} className="issue error small">{p}</p>)}
      {loaded.length === 0 && <p className="muted small">No assignments yet. Your instructor gives you a <code>.llpack</code> file; import it here.</p>}
      {loaded.map((lp) => (
        <div key={lp.pack.id} className="stack" style={{ gap: 6 }}>
          <div className="row">
            <strong>{lp.pack.title}</strong>
            <span className="muted small">{lp.pack.course}{lp.pack.instructor ? ` · ${lp.pack.instructor}` : ''}</span>
            <span className="spacer" />
            {confirmRemove === lp.pack.id ? (
              <>
                <span className="small">Remove this pack? Your attempts are kept.</span>
                <button className="btn btn-sm" onClick={() => setConfirmRemove(null)}>Keep</button>
                <button className="btn btn-sm btn-danger" onClick={() => { setConfirmRemove(null); void remove.mutateAsync(lp.pack.id); }}>Remove</button>
              </>
            ) : (
              <button className="btn btn-ghost btn-sm" onClick={() => setConfirmRemove(lp.pack.id)}>Remove</button>
            )}
          </div>
          <PackAssignments lp={lp} today={today} onOpen={onOpen} />
        </div>
      ))}
    </section>
  );
}

function PackAssignments({ lp, today, onOpen }: { lp: LoadedPack; today: string; onOpen: (packId: string, assignmentId: string) => void }) {
  const { data: attempts = [] } = useAssignmentAttempts(lp.pack.id);
  return (
    <table className="grid" aria-label={`Assignments in ${lp.pack.title}`}>
      <thead><tr><th>Assignment</th><th>Due</th><th className="num">Done</th><th className="num">Score</th><th /></tr></thead>
      <tbody>
        {lp.pack.assignments.map((a) => {
          const st = itemStatuses(lp, a, attempts);
          const done = st.filter((s) => s.best).length;
          const pct = st.length ? st.reduce((s, x) => s + (x.best ? x.best.score / x.best.maxScore : 0), 0) / st.length : 0;
          const overdue = today > a.dueDate;
          return (
            <tr key={a.id}>
              <td>{a.title}</td>
              <td className="nowrap">{formatDate(a.dueDate)} {overdue ? <span className="badge void">Past due</span> : null}</td>
              <td className="num">{done}/{st.length}</td>
              <td className="num" data-testid={`asg-score-${a.id}`}>{Math.round(pct * 100)}%</td>
              <td><button className="btn btn-sm" onClick={() => onOpen(lp.pack.id, a.id)}>Open</button></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function AssignmentView({ lp, assignment: a, onBack, onRun }: { lp: LoadedPack; assignment: Assignment; onBack: () => void; onRun: (exerciseId: string) => void }) {
  const { data: attempts = [] } = useAssignmentAttempts(lp.pack.id);
  const st = itemStatuses(lp, a, attempts);
  const today = localToday();
  const revealed = solutionsRevealed(a, today);
  return (
    <>
      <div className="page-header">
        <div className="titles">
          <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ alignSelf: 'flex-start' }}>← Learn</button>
          <h1>{a.title}</h1>
          <p className="muted">
            {lp.pack.title} · due {formatDate(a.dueDate)} · {a.attemptsAllowed === null ? 'unlimited attempts' : `${a.attemptsAllowed} attempt${a.attemptsAllowed === 1 ? '' : 's'} per problem`} ·{' '}
            {revealed ? 'answer keys released' : a.reveal === 'never' ? 'answer keys stay locked' : 'answer keys are released after the due date'}
          </p>
        </div>
      </div>
      <section className="card table-wrap">
        <table className="grid" aria-label="Assignment problems">
          <thead><tr><th>Problem</th><th>Module</th><th className="num">Attempts</th><th className="num">Best</th><th /></tr></thead>
          <tbody>
            {st.map((s, i) => {
              const left = a.attemptsAllowed === null ? null : a.attemptsAllowed - s.attempts.length;
              return (
                <tr key={s.exerciseId}>
                  <td>{i + 1}. {s.exercise?.title ?? s.exerciseId}</td>
                  <td className="small">{s.exercise ? `Module ${MODULES.find((m) => m.id === s.exercise!.moduleId)?.number ?? ''}` : ''}</td>
                  <td className="num">{s.attempts.length}{a.attemptsAllowed !== null ? ` of ${a.attemptsAllowed}` : ''}</td>
                  <td className="num">{s.best ? `${Math.round((s.best.score / s.best.maxScore) * 100)}%` : '—'}</td>
                  <td><button className="btn btn-sm" disabled={!s.exercise} onClick={() => onRun(s.exerciseId)}>{left !== null && left <= 0 ? 'Review' : s.attempts.length ? 'Try again' : 'Start'}</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p className="muted small">Your best attempt counts. Submissions after the due date are marked late in your results file.</p>
    </>
  );
}
