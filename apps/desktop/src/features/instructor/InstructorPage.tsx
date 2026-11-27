/**
 * Instructor mode (M12): protected by a password (PBKDF2-SHA-256, stored in
 * this computer's app database). Build an assignment pack — assignments with
 * due dates, attempt limits and a reveal policy, built-in exercises and your
 * own problems — export it as a .llpack file for students, and check the
 * results CSV files they hand in.
 *
 * The draft is saved on this computer as you work. Security is deterrence
 * only; see docs/INSTRUCTOR.md.
 */
import { chartFor, checkPassword, hashPassword, MODULES, randomSeed, sealExercise, signPack, verifyResults, type Assignment, type CustomExerciseDraft, type ModuleId, type ResultRow, type RevealPolicy } from '@ledgerlab/content';
import type { ChartTemplateId } from '@ledgerlab/content';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/Icon';
import { MoneyInput } from '../../components/MoneyInput';
import { useToast } from '../../components/Toast';
import { formatDate } from '../../lib/format';
import { useAppDb, useAppMutation } from '../../session/AppData';
import { useSession } from '../../session/SessionContext';

const PASSWORD_KEY = 'instructor.passwordHash';
const DRAFT_KEY = 'instructor.draft';
const newId = () => globalThis.crypto.randomUUID();

interface Draft {
  packId: string;
  title: string;
  course: string;
  instructor: string;
  assignments: Assignment[];
  custom: CustomExerciseDraft[];
}

const emptyDraft = (): Draft => ({ packId: newId(), title: 'Assignments', course: '', instructor: '', assignments: [], custom: [] });

export function InstructorPage({ onBack }: { onBack: () => void }) {
  const db = useAppDb();
  const { data: stored, isLoading } = useQuery({ queryKey: ['app', 'setting', PASSWORD_KEY], enabled: db !== null, queryFn: () => db!.setting(PASSWORD_KEY) });
  const [unlocked, setUnlocked] = useState(false);
  return (
    <>
      <div className="page-header">
        <div className="titles">
          <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ alignSelf: 'flex-start' }}>← Learn</button>
          <h1>Instructor</h1>
          <p className="muted">Create assignment packs for your students and check the results they hand in.</p>
        </div>
        {unlocked && (
          <>
            <span className="spacer" />
            <button className="btn" onClick={() => setUnlocked(false)}><Icon name="lock" size={16} /> Lock</button>
          </>
        )}
      </div>
      {isLoading || db === null ? null : unlocked ? <Workspace /> : <Gate hasPassword={stored !== null && stored !== undefined} stored={stored ?? null} onUnlock={() => setUnlocked(true)} />}
    </>
  );
}

function Gate({ hasPassword, stored, onUnlock }: { hasPassword: boolean; stored: string | null; onUnlock: () => void }) {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const setPassword = useAppMutation((d, hash: string) => d.setSetting(PASSWORD_KEY, hash));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (hasPassword) {
        if (await checkPassword(pw, stored as string)) onUnlock();
        else setError('That password is not correct.');
      } else {
        if (pw !== pw2) throw new Error('The two passwords do not match.');
        await setPassword.mutateAsync(await hashPassword(pw));
        onUnlock();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card card-body stack" style={{ maxWidth: 460 }} aria-label="Instructor password">
      <h2>{hasPassword ? 'Enter the instructor password' : 'Set an instructor password'}</h2>
      {!hasPassword && <p className="muted small">The password protects instructor mode on this computer. It is stored only as a salted PBKDF2-SHA-256 hash. There is no recovery: if it is forgotten, reset LedgerLab’s app data on this computer.</p>}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="field"><span>Password</span><input className="input" type="password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} autoComplete={hasPassword ? 'current-password' : 'new-password'} /></label>
        {!hasPassword && <label className="field"><span>Repeat password</span><input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" /></label>}
        {error && <p className="issue error small" role="alert">{error}</p>}
        <div><button className="btn btn-primary" type="submit" disabled={busy || !pw}>{hasPassword ? 'Unlock' : 'Set password'}</button></div>
      </form>
    </section>
  );
}

function Workspace() {
  const db = useAppDb();
  const toast = useToast();
  const { platform } = useSession();
  const [draft, setDraft] = useState<Draft | null>(null);
  const saveDraft = useAppMutation((d, json: string) => d.setSetting(DRAFT_KEY, json));
  useEffect(() => {
    void db?.setting(DRAFT_KEY).then((s) => setDraft(s ? (JSON.parse(s) as Draft) : emptyDraft()));
  }, [db]);
  const update = (fn: (d: Draft) => Draft) =>
    setDraft((d) => {
      const next = fn(d as Draft);
      saveDraft.mutate(JSON.stringify(next));
      return next;
    });
  if (!draft) return null;

  const exportPack = async () => {
    try {
      if (!draft.title.trim()) throw new Error('Give the pack a title.');
      if (draft.assignments.length === 0) throw new Error('Add at least one assignment.');
      for (const a of draft.assignments) if (!a.title.trim() || !a.dueDate || a.items.length === 0) throw new Error(`Assignment “${a.title || '(untitled)'}” needs a title, a due date and at least one problem.`);
      const used = new Set(draft.assignments.flatMap((a) => a.items.map((i) => i.exerciseId)));
      const custom = [];
      for (const c of draft.custom.filter((x) => used.has(x.id))) custom.push(await sealExercise(draft.packId, c));
      const pack = await signPack({ format: 'ledgerlab.pack', version: 1, id: draft.packId, title: draft.title.trim(), course: draft.course.trim(), instructor: draft.instructor.trim(), createdAt: new Date().toISOString(), assignments: draft.assignments, customExercises: custom });
      const name = `${pack.title}.llpack`.replace(/[^\p{L}\p{N} _.-]+/gu, '');
      const where = await platform.saveFile({ defaultName: name, filterName: 'LedgerLab assignment pack', extension: 'llpack', data: new TextEncoder().encode(JSON.stringify(pack, null, 2)) });
      if (where) toast(`Assignment pack saved to ${where}. Give this file to your students.`);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  return (
    <div className="stack" style={{ gap: 16 }}>
      <section className="card card-body stack" aria-label="Pack">
        <h2>Assignment pack</h2>
        <div className="form-grid">
          <label className="field"><span>Pack title</span><input className="input" value={draft.title} onChange={(e) => update((d) => ({ ...d, title: e.target.value }))} /></label>
          <label className="field"><span>Course</span><input className="input" value={draft.course} onChange={(e) => update((d) => ({ ...d, course: e.target.value }))} placeholder="e.g. ACC 201, Fall 2026" /></label>
          <label className="field"><span>Instructor</span><input className="input" value={draft.instructor} onChange={(e) => update((d) => ({ ...d, instructor: e.target.value }))} /></label>
        </div>
        <div className="row wrap">
          <button className="btn btn-primary" onClick={() => void exportPack()}><Icon name="download" size={16} /> Export pack for students</button>
          <span className="muted small">Students import it in Learn → Assignments. Re-exporting the same pack updates it on students’ computers (their attempts are kept).</span>
          <span className="spacer" />
          <button className="btn btn-ghost btn-sm" onClick={() => update(() => emptyDraft())}>Start a new pack</button>
        </div>
      </section>

      <AssignmentsEditor draft={draft} update={update} />
      <CustomEditor draft={draft} update={update} />
      <ResultsChecker />
    </div>
  );
}

function AssignmentsEditor({ draft, update }: { draft: Draft; update: (fn: (d: Draft) => Draft) => void }) {
  const options = useMemo(() => [...MODULES.flatMap((m) => m.exercises.map((e) => ({ id: e.id, label: `Module ${m.number} · ${e.stage === 'case' ? 'Case' : 'Guided'} · ${e.title}` }))), ...draft.custom.map((c) => ({ id: c.id, label: `Your problem · ${c.title}` }))], [draft.custom]);
  const setA = (id: string, fn: (a: Assignment) => Assignment) => update((d) => ({ ...d, assignments: d.assignments.map((a) => (a.id === id ? fn(a) : a)) }));
  const [pick, setPick] = useState<Record<string, string>>({});
  return (
    <section className="card card-body stack" aria-label="Assignments">
      <div className="row"><h2 style={{ margin: 0 }}>Assignments</h2><span className="spacer" /><button className="btn btn-sm" onClick={() => update((d) => ({ ...d, assignments: [...d.assignments, { id: newId(), title: `Assignment ${d.assignments.length + 1}`, dueDate: '', items: [], attemptsAllowed: 3, reveal: 'after_due' }] }))}><Icon name="plus" size={14} /> Add assignment</button></div>
      {draft.assignments.length === 0 && <p className="muted small">No assignments yet.</p>}
      {draft.assignments.map((a, ai) => (
        <div key={a.id} className="card card-body stack" style={{ background: 'var(--surface-2, transparent)' }} aria-label={`Assignment ${ai + 1}`}>
          <div className="form-grid">
            <label className="field"><span>Title</span><input className="input" value={a.title} onChange={(e) => setA(a.id, (x) => ({ ...x, title: e.target.value }))} /></label>
            <label className="field"><span>Due date</span><input className="input" type="date" value={a.dueDate} onChange={(e) => setA(a.id, (x) => ({ ...x, dueDate: e.target.value }))} /></label>
            <label className="field"><span>Attempts per problem</span><select className="input" value={a.attemptsAllowed ?? 0} onChange={(e) => setA(a.id, (x) => ({ ...x, attemptsAllowed: Number(e.target.value) || null }))}>{[1, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}</option>)}<option value={0}>Unlimited</option></select></label>
            <label className="field"><span>Answer keys</span><select className="input" value={a.reveal} onChange={(e) => setA(a.id, (x) => ({ ...x, reveal: e.target.value as RevealPolicy }))}><option value="after_due">Locked until after the due date</option><option value="never">Always locked</option><option value="always">Not locked (practice)</option></select></label>
          </div>
          <table className="grid" aria-label={`Problems in ${a.title}`}>
            <thead><tr><th>Problem</th><th>Version</th><th /></tr></thead>
            <tbody>
              {a.items.map((it, i) => (
                <tr key={`${it.exerciseId}-${i}`}>
                  <td className="small">{options.find((o) => o.id === it.exerciseId)?.label ?? it.exerciseId}</td>
                  <td className="small">{it.exerciseId.startsWith('custom.') ? '—' : it.seed === null ? 'Different for each student' : `Same for everyone (#${it.seed})`}</td>
                  <td className="nowrap">
                    {!it.exerciseId.startsWith('custom.') && <button className="btn btn-ghost btn-sm" onClick={() => setA(a.id, (x) => ({ ...x, items: x.items.map((y, j) => (j === i ? { ...y, seed: y.seed === null ? randomSeed() : null } : y)) }))}>Switch version</button>}
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Remove problem" onClick={() => setA(a.id, (x) => ({ ...x, items: x.items.filter((_, j) => j !== i) }))}><Icon name="trash" size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="row wrap">
            <select className="input" aria-label={`Add a problem to ${a.title}`} value={pick[a.id] ?? ''} onChange={(e) => setPick((p) => ({ ...p, [a.id]: e.target.value }))} style={{ maxWidth: 520 }}>
              <option value="">Choose a problem…</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <button className="btn btn-sm" disabled={!pick[a.id]} onClick={() => { const id = pick[a.id] as string; setA(a.id, (x) => ({ ...x, items: [...x.items, { exerciseId: id, seed: id.startsWith('custom.') ? 0 : randomSeed() }] })); setPick((p) => ({ ...p, [a.id]: '' })); }}>Add problem</button>
            <span className="spacer" />
            <button className="btn btn-ghost btn-sm" onClick={() => update((d) => ({ ...d, assignments: d.assignments.filter((x) => x.id !== a.id) }))}>Delete assignment</button>
          </div>
          {a.dueDate && <p className="muted small">Due {formatDate(a.dueDate)} (inclusive). Later submissions are marked late.</p>}
        </div>
      ))}
    </section>
  );
}

type Line = { accountId: string; debit: number; credit: number };

function CustomEditor({ draft, update }: { draft: Draft; update: (fn: (d: Draft) => Draft) => void }) {
  const set = (id: string, fn: (c: CustomExerciseDraft) => CustomExerciseDraft) => update((d) => ({ ...d, custom: d.custom.map((c) => (c.id === id ? fn(c) : c)) }));
  const add = (kind: 'numeric' | 'journal') =>
    update((d) => ({
      ...d,
      custom: [
        ...d.custom,
        {
          id: `custom.${newId()}`,
          title: kind === 'numeric' ? 'New calculation problem' : 'New journal entry problem',
          moduleId: 'm1',
          summary: 'Instructor problem',
          intro: [{ t: 'p', text: '' }],
          spec: kind === 'numeric' ? { kind: 'numeric', questions: [{ id: 'q1', label: '', answer: 0 }] } : { kind: 'journal', chartTemplate: 'service', entries: [{ id: 'e1', date: '2026-01-31', prompt: '', key: { lines: [{ accountId: '', debit: 0, credit: 0 }, { accountId: '', debit: 0, credit: 0 }] } }] },
        },
      ],
    }));
  return (
    <section className="card card-body stack" aria-label="Your problems">
      <div className="row wrap"><h2 style={{ margin: 0 }}>Your problems</h2><span className="spacer" /><button className="btn btn-sm" onClick={() => add('numeric')}><Icon name="plus" size={14} /> Calculation problem</button><button className="btn btn-sm" onClick={() => add('journal')}><Icon name="plus" size={14} /> Journal entry problem</button></div>
      <p className="muted small">Write the problem and its answer key. Keys are sealed in the exported pack and graded automatically. Add them to an assignment above.</p>
      {draft.custom.map((c) => {
        const text = c.intro[0]?.t === 'p' ? c.intro[0].text : '';
        return (
          <div key={c.id} className="card card-body stack" aria-label={`Problem ${c.title}`}>
            <div className="form-grid">
              <label className="field"><span>Problem title</span><input className="input" value={c.title} onChange={(e) => set(c.id, (x) => ({ ...x, title: e.target.value }))} /></label>
              <label className="field"><span>Module</span><select className="input" value={c.moduleId} onChange={(e) => set(c.id, (x) => ({ ...x, moduleId: e.target.value as ModuleId }))}>{MODULES.map((m) => <option key={m.id} value={m.id}>Module {m.number}: {m.title}</option>)}</select></label>
            </div>
            <label className="field"><span>Problem text</span><textarea className="input" rows={3} value={text} onChange={(e) => set(c.id, (x) => ({ ...x, intro: [{ t: 'p', text: e.target.value }] }))} /></label>
            {c.spec.kind === 'numeric' && <NumericKey c={c} set={set} />}
            {c.spec.kind === 'journal' && <JournalKey c={c} set={set} />}
            <div className="row"><span className="spacer" /><button className="btn btn-ghost btn-sm" onClick={() => update((d) => ({ ...d, custom: d.custom.filter((x) => x.id !== c.id), assignments: d.assignments.map((a) => ({ ...a, items: a.items.filter((i) => i.exerciseId !== c.id) })) }))}>Delete problem</button></div>
          </div>
        );
      })}
    </section>
  );
}

function NumericKey({ c, set }: { c: CustomExerciseDraft; set: (id: string, fn: (c: CustomExerciseDraft) => CustomExerciseDraft) => void }) {
  if (c.spec.kind !== 'numeric') return null;
  const qs = c.spec.questions;
  const setQ = (i: number, patch: Partial<(typeof qs)[number]>) => set(c.id, (x) => (x.spec.kind === 'numeric' ? { ...x, spec: { ...x.spec, questions: x.spec.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) } } : x));
  return (
    <div className="stack" style={{ gap: 6 }}>
      {qs.map((q, i) => (
        <div key={q.id} className="row wrap">
          <input className="input" aria-label={`Question ${i + 1}`} placeholder="Question, e.g. Net income for January" value={q.label} onChange={(e) => setQ(i, { label: e.target.value })} style={{ flex: 2, minWidth: 240 }} />
          <label className="row small"><input type="checkbox" checked={q.isMoney !== false} onChange={(e) => setQ(i, e.target.checked ? { isMoney: undefined as never, answer: Math.round(q.answer * 100) } : { isMoney: false, answer: q.answer / 100 })} /> Money</label>
          {q.isMoney === false ? (
            <input className="input" aria-label={`Answer ${i + 1}`} inputMode="decimal" value={String(q.answer)} onChange={(e) => setQ(i, { answer: Number(e.target.value) || 0 })} style={{ width: 120 }} />
          ) : (
            <span style={{ width: 150 }}><MoneyInput value={q.answer} ariaLabel={`Answer ${i + 1}`} onChange={(m) => setQ(i, { answer: m })} /></span>
          )}
          <button className="btn btn-ghost btn-icon btn-sm" aria-label={`Remove question ${i + 1}`} disabled={qs.length === 1} onClick={() => set(c.id, (x) => (x.spec.kind === 'numeric' ? { ...x, spec: { ...x.spec, questions: x.spec.questions.filter((_, j) => j !== i) } } : x))}><Icon name="trash" size={14} /></button>
        </div>
      ))}
      <div><button className="btn btn-sm" onClick={() => set(c.id, (x) => (x.spec.kind === 'numeric' ? { ...x, spec: { ...x.spec, questions: [...x.spec.questions, { id: `q${x.spec.questions.length + 1}`, label: '', answer: 0 }] } } : x))}>Add question</button></div>
    </div>
  );
}

function JournalKey({ c, set }: { c: CustomExerciseDraft; set: (id: string, fn: (c: CustomExerciseDraft) => CustomExerciseDraft) => void }) {
  if (c.spec.kind !== 'journal') return null;
  const spec = c.spec;
  const chart = chartFor(spec.chartTemplate);
  const accounts = chart.accounts.filter((a) => a.isActive && !a.isHeader);
  const setSpec = (fn: (s: typeof spec) => typeof spec) => set(c.id, (x) => (x.spec.kind === 'journal' ? { ...x, spec: fn(x.spec) } : x));
  const setLine = (ei: number, li: number, patch: Partial<Line>) => setSpec((s) => ({ ...s, entries: s.entries.map((e, j) => (j === ei ? { ...e, key: { lines: e.key.lines.map((l, k) => (k === li ? { ...l, ...patch } : l)) } } : e)) }));
  return (
    <div className="stack" style={{ gap: 8 }}>
      <label className="field" style={{ maxWidth: 320 }}><span>Chart of accounts</span><select className="input" value={spec.chartTemplate} onChange={(e) => setSpec((s) => ({ ...s, chartTemplate: e.target.value as ChartTemplateId }))}><option value="service">Service business</option><option value="merchandiser">Merchandiser</option><option value="corporation">Merchandising corporation</option></select></label>
      {spec.entries.map((e, ei) => {
        const dr = e.key.lines.reduce((s, l) => s + l.debit, 0);
        const cr = e.key.lines.reduce((s, l) => s + l.credit, 0);
        return (
          <div key={e.id} className="stack" style={{ gap: 4 }}>
            <div className="row wrap">
              <input className="input" aria-label={`Entry ${ei + 1} instruction`} placeholder="What to record" value={e.prompt} onChange={(ev) => setSpec((s) => ({ ...s, entries: s.entries.map((x, j) => (j === ei ? { ...x, prompt: ev.target.value } : x)) }))} style={{ flex: 2, minWidth: 240 }} />
              <input className="input" type="date" aria-label={`Entry ${ei + 1} date`} value={e.date} onChange={(ev) => setSpec((s) => ({ ...s, entries: s.entries.map((x, j) => (j === ei ? { ...x, date: ev.target.value } : x)) }))} />
            </div>
            {e.key.lines.map((l, li) => (
              <div key={li} className="row">
                <select className="input" aria-label={`Entry ${ei + 1} line ${li + 1} account`} value={l.accountId} onChange={(ev) => setLine(ei, li, { accountId: ev.target.value })} style={{ flex: 2 }}>
                  <option value="">Account…</option>
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.code} {a.name}</option>)}
                </select>
                <span style={{ width: 130 }}><MoneyInput value={l.debit} ariaLabel={`Entry ${ei + 1} line ${li + 1} debit`} onChange={(m) => setLine(ei, li, { debit: m, credit: m ? 0 : l.credit })} /></span>
                <span style={{ width: 130 }}><MoneyInput value={l.credit} ariaLabel={`Entry ${ei + 1} line ${li + 1} credit`} onChange={(m) => setLine(ei, li, { credit: m, debit: m ? 0 : l.debit })} /></span>
              </div>
            ))}
            <div className="row">
              <button className="btn btn-sm" onClick={() => setSpec((s) => ({ ...s, entries: s.entries.map((x, j) => (j === ei ? { ...x, key: { lines: [...x.key.lines, { accountId: '', debit: 0, credit: 0 }] } } : x)) }))}>Add line</button>
              <span className={`small ${dr === cr && dr > 0 ? 'muted' : ''}`}>{dr === cr && dr > 0 ? '✓ Balanced' : `Debits ${(dr / 100).toFixed(2)} ≠ credits ${(cr / 100).toFixed(2)}`}</span>
            </div>
          </div>
        );
      })}
      <div><button className="btn btn-sm" onClick={() => setSpec((s) => ({ ...s, entries: [...s.entries, { id: `e${s.entries.length + 1}`, date: s.entries.at(-1)?.date ?? '2026-01-31', prompt: '', key: { lines: [{ accountId: '', debit: 0, credit: 0 }, { accountId: '', debit: 0, credit: 0 }] } }] }))}>Add entry</button></div>
    </div>
  );
}

function ResultsChecker() {
  const toast = useToast();
  const { platform } = useSession();
  const [rows, setRows] = useState<(ResultRow & { valid: boolean; file: string })[]>([]);
  const add = async () => {
    const f = await platform.openTextFile({ filterName: 'Results CSV', extensions: ['csv'] });
    if (!f) return;
    const v = await verifyResults(f.text);
    if (v.rows.length === 0 && v.problems.length) return toast(v.problems[0] as string, 'error');
    setRows((r) => [...r, ...v.rows.map((x) => ({ ...x, file: f.name }))]);
    toast(v.problems[0] ?? `${v.rows.length} result row${v.rows.length === 1 ? '' : 's'} checked: all unchanged.`, v.problems.length ? 'error' : undefined);
  };
  return (
    <section className="card card-body stack" aria-label="Check results">
      <div className="row"><h2 style={{ margin: 0 }}>Check students’ results</h2><span className="spacer" /><button className="btn btn-sm" onClick={() => void add()}><Icon name="folder" size={14} /> Add results file…</button>{rows.length > 0 && <button className="btn btn-ghost btn-sm" onClick={() => setRows([])}>Clear</button>}</div>
      <p className="muted small">Each row carries a check code. A row edited after export is flagged. (This deters casual edits; it is not proof against a determined student. See the documentation.)</p>
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="grid" aria-label="Checked results">
            <thead><tr><th>Student</th><th>ID</th><th>Assignment</th><th>Problem</th><th className="num">Score</th><th className="num">Attempts</th><th>Late</th><th>Check</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td>{r.student}</td>
                  <td>{r.studentId}</td>
                  <td>{r.assignment}</td>
                  <td className="small">{r.exerciseId}</td>
                  <td className="num">{r.bestScore} / {r.maxScore}</td>
                  <td className="num">{r.attempts}</td>
                  <td>{r.late ? 'Late' : ''}</td>
                  <td>{r.valid ? <span className="badge ok">✓ unchanged</span> : <span className="badge void">Edited</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
