/** Learn: course home with progress, module pages, lessons and exercises. */
import { exerciseById, moduleById, MODULES, moduleProgress, practiceRef, randomSeed, type LearnModule, type Lesson, type Mastery, type PracticeSet } from '@ledgerlab/content';
import { Dialog } from '../../components/Dialog';
import { useToast } from '../../components/Toast';
import { useSession } from '../../session/SessionContext';
import { useEffect, useState } from 'react';
import { Icon } from '../../components/Icon';
import { MoneyFormatOverride } from '../../lib/format';
import { useAppMutation, useLearnStats, useLessonStatus, useProfile } from '../../session/AppData';
import { Blocks } from './Blocks';
import { ExerciseRunner } from './ExerciseRunner';
import { AssignmentsPanel, AssignmentView, exerciseIn, localToday, studentSeed, useAssignmentAttempts, usePacks, type LoadedPack } from './Assignments';
import { solutionsRevealed, type Assignment } from '@ledgerlab/content';
import { InstructorPage } from '../instructor/InstructorPage';

type Route =
  | { to: 'home' }
  | { to: 'assignment'; packId: string; assignmentId: string }
  | { to: 'assignment-item'; packId: string; assignmentId: string; exerciseId: string }
  | { to: 'instructor' }
  | { to: 'module'; id: string } | { to: 'lesson'; moduleId: string; lessonId: string } | { to: 'exercise'; moduleId: string; exerciseId: string };

const MASTERY_LABEL: Record<Mastery, string> = { not_started: 'Not started', learning: 'Learning', practiced: 'Practiced', mastered: 'Mastered' };
const USD = { currency: 'USD', minorUnits: 2 };

export function LearnPage() {
  const [route, setRoute] = useState<Route>({ to: 'home' });
  useEffect(() => {
    document.querySelector('.content')?.scrollTo({ top: 0 });
  }, [route]);

  let body;
  if (route.to === 'module') {
    const m = moduleById(route.id);
    body = m ? <ModuleView module={m} go={setRoute} /> : null;
  } else if (route.to === 'lesson') {
    const m = moduleById(route.moduleId);
    const l = m?.lessons.find((x) => x.id === route.lessonId);
    body = m && l ? <LessonView module={m} lesson={l} go={setRoute} /> : null;
  } else if (route.to === 'exercise') {
    const ex = exerciseById(route.exerciseId);
    body = ex ? <ExerciseRunner key={ex.id} exercise={ex} onBack={() => setRoute({ to: 'module', id: route.moduleId })} /> : null;
  } else if (route.to === 'assignment' || route.to === 'assignment-item') {
    body = <AssignmentRoute route={route} go={setRoute} />;
  } else if (route.to === 'instructor') {
    body = <InstructorPage onBack={() => setRoute({ to: 'home' })} />;
  } else {
    body = <Home go={setRoute} />;
  }
  return (
    <MoneyFormatOverride.Provider value={USD}>
      <div className="page learn">{body}</div>
    </MoneyFormatOverride.Provider>
  );
}

function AssignmentRoute({ route, go }: { route: Extract<Route, { to: 'assignment' | 'assignment-item' }>; go: (r: Route) => void }) {
  const { data } = usePacks();
  const lp = data?.loaded.find((l) => l.pack.id === route.packId);
  const a = lp?.pack.assignments.find((x) => x.id === route.assignmentId);
  if (!lp || !a) return data ? <p className="muted">This assignment is no longer available.</p> : null;
  if (route.to === 'assignment') return <AssignmentView lp={lp} assignment={a} onBack={() => go({ to: 'home' })} onRun={(exerciseId) => go({ ...route, to: 'assignment-item', exerciseId })} />;
  return <AssignmentItem lp={lp} assignment={a} exerciseId={route.exerciseId} onBack={() => go({ to: 'assignment', packId: route.packId, assignmentId: route.assignmentId })} />;
}

function AssignmentItem({ lp, assignment: a, exerciseId, onBack }: { lp: LoadedPack; assignment: Assignment; exerciseId: string; onBack: () => void }) {
  const { data: profile } = useProfile();
  const { data: attempts } = useAssignmentAttempts(lp.pack.id);
  const ex = exerciseIn(lp, exerciseId);
  const item = a.items.find((i) => i.exerciseId === exerciseId);
  if (!ex || !item || !profile || !attempts) return null;
  const used = attempts.filter((x) => x.assignmentId === a.id && x.exerciseId === exerciseId).length;
  const seed = item.seed ?? studentSeed(`${profile.studentId ?? ''}|${profile.displayName}`, a.id, exerciseId);
  return (
    <ExerciseRunner
      key={`${a.id}-${exerciseId}`}
      exercise={ex}
      backLabel={`Back to ${a.title}`}
      onBack={onBack}
      assignment={{ packId: lp.pack.id, assignmentId: a.id, title: a.title, seed, locked: !solutionsRevealed(a, localToday()), attemptsLeft: a.attemptsAllowed === null ? null : a.attemptsAllowed - used }}
    />
  );
}

function useProgress() {
  const { data: stats } = useLearnStats();
  const { data: lessons } = useLessonStatus();
  return (m: LearnModule) => moduleProgress(m, stats ?? new Map(), lessons ?? { completed: new Set(), viewed: new Set() });
}

function ProgressBar({ value, label }: { value: number; label: string }) {
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

function Home({ go }: { go: (r: Route) => void }) {
  const progressOf = useProgress();
  const { data: profile } = useProfile();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [sid, setSid] = useState('');
  const save = useAppMutation((db, p: { displayName: string; studentId: string }) => db.updateProfile(p));
  const available = MODULES.filter((m) => !m.comingIn);
  const overall = available.reduce((s, m) => s + progressOf(m).percent, 0) / Math.max(1, available.length);

  return (
    <>
      <div className="page-header">
        <div className="titles">
          <h1>Learn</h1>
          <p className="muted">Each module has concept lessons, a worked example, guided practice with hints, and an independent case set. Practice happens with the same tools as the real software.</p>
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => go({ to: 'instructor' })}><Icon name="lock" size={16} /> Instructor</button>
      </div>
      <section className="card card-body row wrap" aria-label="Your progress">
        <Icon name="learn" size={22} />
        {editing ? (
          <form className="row wrap" onSubmit={(e) => { e.preventDefault(); void save.mutateAsync({ displayName: name, studentId: sid }).then(() => setEditing(false)); }}>
            <input className="input" aria-label="Your name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
            <input className="input" aria-label="Student ID" value={sid} onChange={(e) => setSid(e.target.value)} placeholder="Student ID (optional)" />
            <button className="btn btn-primary btn-sm" type="submit">Save</button>
          </form>
        ) : (
          <>
            <div>
              <strong>{profile?.displayName ?? 'Student'}</strong>
              {profile?.studentId && <span className="muted small"> · {profile.studentId}</span>}
              <div className="muted small">Progress is saved on this computer.</div>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => { setName(profile?.displayName ?? ''); setSid(profile?.studentId ?? ''); setEditing(true); }}>Edit</button>
          </>
        )}
        <span className="spacer" />
        <div style={{ minWidth: 220 }}>
          <div className="small muted">Available modules: {Math.round(overall * 100)}% complete</div>
          <ProgressBar value={overall} label="Overall progress" />
        </div>
      </section>
      <AssignmentsPanel onOpen={(packId, assignmentId) => go({ to: 'assignment', packId, assignmentId })} />
      <div className="module-grid">
        {MODULES.map((m) => {
          const p = progressOf(m);
          const ready = !m.comingIn;
          return (
            <button key={m.id} className={`card module-card${ready ? '' : ' locked'}`} onClick={() => ready && go({ to: 'module', id: m.id })} disabled={!ready} aria-label={`Module ${m.number}: ${m.title}`}>
              <div className="row">
                <span className="module-no">{m.number}</span>
                <span className="spacer" />
                {ready ? <span className={`badge mastery-${p.mastery}`}>{MASTERY_LABEL[p.mastery]}</span> : <span className="badge">Coming in {m.comingIn}</span>}
              </div>
              <h3>{m.title}</h3>
              <p className="muted small">{m.summary}</p>
              {ready && (
                <div className="stack" style={{ gap: 4, marginTop: 'auto' }}>
                  <ProgressBar value={p.percent} label={`Module ${m.number} progress`} />
                  <span className="faint small">{p.lessonsCompleted}/{p.lessonsTotal} lessons · {m.exercises.length} exercises</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
      <p className="muted small">Module numbers follow the course plan (module n supports chapter n of the textbook). All lessons, companies and exercises are original.</p>
    </>
  );
}

function ModuleView({ module: m, go }: { module: LearnModule; go: (r: Route) => void }) {
  const progressOf = useProgress();
  const { data: stats } = useLearnStats();
  const { data: lessons } = useLessonStatus();
  const p = progressOf(m);
  const group = (stage: 'guided' | 'case') => m.exercises.filter((e) => e.stage === stage);
  return (
    <>
      <div className="page-header">
        <div className="titles">
          <button className="btn btn-ghost btn-sm" onClick={() => go({ to: 'home' })} style={{ alignSelf: 'flex-start' }}>← All modules</button>
          <h1>Module {m.number}: {m.title}</h1>
          <p className="muted">{m.summary}</p>
        </div>
        <span className="spacer" />
        <div style={{ minWidth: 220 }}>
          <span className={`badge mastery-${p.mastery}`}>{MASTERY_LABEL[p.mastery]}</span>
          <ProgressBar value={p.percent} label="Module progress" />
          <span className="faint small">Mastered = all guided and case exercises at 80% or more.</span>
        </div>
      </div>
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Lessons</h2></div>
          <ol className="link-list">
            {m.lessons.map((l) => (
              <li key={l.id}>
                <button className="link-row" onClick={() => go({ to: 'lesson', moduleId: m.id, lessonId: l.id })}>
                  <Icon name={lessons?.completed.has(l.id) ? 'check' : l.kind === 'worked_example' ? 'sparkle' : 'journal'} size={16} />
                  <span>{l.title}</span>
                  <span className="spacer" />
                  <span className="faint small">{l.kind === 'worked_example' ? 'Worked example · ' : ''}{l.minutes} min</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
        <section className="card">
          <div className="card-head"><h2>Practice</h2></div>
          {(['guided', 'case'] as const).map((stage) => (
            <div key={stage}>
              <div className="link-group">{stage === 'guided' ? 'Guided practice (hints and solutions)' : 'Case set (independent)'}</div>
              <ol className="link-list">
                {group(stage).map((e) => {
                  const s = stats?.get(e.id);
                  return (
                    <li key={e.id}>
                      <button className="link-row" onClick={() => go({ to: 'exercise', moduleId: m.id, exerciseId: e.id })}>
                        <Icon name={s && s.best >= 0.8 ? 'check' : 'plus'} size={16} />
                        <span>{e.title}<span className="faint small"> · {e.summary}</span></span>
                        <span className="spacer" />
                        <span className="small">{s ? `${Math.round(s.best * 100)}%` : '—'}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          ))}
        </section>
      </div>
      {(m.practiceSets ?? []).map((ps) => (
        <PracticeSetCard key={ps.id} set={ps} />
      ))}
    </>
  );
}

/** Start a practice set: creates a practice company file and opens it. */
function PracticeSetCard({ set }: { set: PracticeSet }) {
  const { platform, session, setSession, close } = useSession();
  const { data: stats } = useLearnStats();
  const toast = useToast();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const passed = set.checkpoints.filter((cp) => (stats?.get(`${set.id}.${cp.id}`)?.best ?? 0) === 1).length;

  const start = async () => {
    setConfirming(false);
    setBusy(true);
    try {
      const seed = randomSeed();
      const inst = set.build(seed);
      if (session) await close();
      const s = await platform.createCompany({
        name: inst.company.name,
        template: inst.company.chartTemplate,
        legalForm: 'corporation',
        industry: inst.company.industry,
        currency: 'USD',
        firstFiscalYearStart: inst.company.firstFiscalYearStart,
        fiscalYearMonths: inst.company.firstFiscalYearMonths,
        exerciseRef: practiceRef(set, seed),
      });
      if (s) setSession(s);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card card-body stack" aria-label={set.title}>
      <div className="row wrap">
        <Icon name="sparkle" size={20} />
        <h2>{set.title}</h2>
        <span className="badge closing">Case · practice set</span>
        <span className="spacer" />
        <span className="small">{passed} of {set.checkpoints.length} checkpoints passed</span>
      </div>
      <p className="muted">{set.summary} It runs in its own company file with its own numbers, so your work is yours alone.</p>
      <ol className="small" style={{ margin: 0, paddingInlineStart: 18 }}>
        {set.checkpoints.map((cp) => (
          <li key={cp.id}>{cp.title} {(stats?.get(`${set.id}.${cp.id}`)?.best ?? 0) === 1 ? '✓' : ''}</li>
        ))}
      </ol>
      <div>
        <button className="btn btn-primary" disabled={busy} onClick={() => (session ? setConfirming(true) : void start())}>
          Start the practice set
        </button>
      </div>
      <Dialog
        open={confirming}
        title="Start the practice set?"
        onClose={() => setConfirming(false)}
        footer={<><button className="btn" onClick={() => setConfirming(false)}>Cancel</button><button className="btn btn-primary" onClick={() => void start()}>Close company and start</button></>}
      >
        <p>This closes <strong>{session?.label}</strong> and creates a new practice company file.{platform.kind === 'browser' ? ' In the browser preview, back up the open company first if you want to keep it.' : ''}</p>
      </Dialog>
    </section>
  );
}

function LessonView({ module: m, lesson, go }: { module: LearnModule; lesson: Lesson; go: (r: Route) => void }) {
  const mark = useAppMutation((db, a: { completed: boolean }) => db.markLesson(lesson.id, m.id, a.completed));
  const { data: status } = useLessonStatus();
  useEffect(() => {
    mark.mutate({ completed: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson.id]);
  const idx = m.lessons.indexOf(lesson);
  const next = m.lessons[idx + 1];
  const done = status?.completed.has(lesson.id) ?? false;
  return (
    <>
      <div className="page-header">
        <div className="titles">
          <button className="btn btn-ghost btn-sm" onClick={() => go({ to: 'module', id: m.id })} style={{ alignSelf: 'flex-start' }}>← Module {m.number}</button>
          <h1>{lesson.title}</h1>
          <p className="muted">{lesson.kind === 'worked_example' ? 'Worked example' : 'Concept'} · about {lesson.minutes} minutes</p>
        </div>
      </div>
      <article className="card card-body lesson">
        <Blocks blocks={lesson.blocks} />
      </article>
      <div className="row wrap">
        <button
          className={`btn ${done ? '' : 'btn-primary'}`}
          onClick={() => {
            mark.mutate({ completed: true });
            if (next) go({ to: 'lesson', moduleId: m.id, lessonId: next.id });
            else go({ to: 'module', id: m.id });
          }}
        >
          {done ? 'Completed ✓ ' : 'Mark complete'}{next ? ' → next lesson' : ' → back to module'}
        </button>
        <span className="spacer" />
        {next && <span className="muted small">Next: {next.title}</span>}
      </div>
    </>
  );
}
