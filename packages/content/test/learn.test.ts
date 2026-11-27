import { describe, expect, it } from 'vitest';
import { chartFor, gradeExercise, modelAnswer, MODULES, moduleProgress, rng, type ExerciseInstance, type ExerciseResponse } from '../src';
import { M1_LESSONS } from '../src/learn/m1';
import { M2_TEST_HOOKS } from '../src/learn/m2';

const SEEDS = Array.from({ length: 250 }, (_, i) => i * 7919 + 1);
const exercises = MODULES.flatMap((m) => m.exercises);

describe('catalog', () => {
  it('has 14 modules and the appendix, with unique ids', () => {
    expect(MODULES.map((m) => m.number)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', 'A']);
    const ids = [...MODULES.map((m) => m.id), ...MODULES.flatMap((m) => m.lessons.map((l) => l.id)), ...exercises.map((e) => e.id)];
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('modules 1–5 are complete: lessons, guided and case exercises', () => {
    for (const m of MODULES.slice(0, 5)) {
      expect(m.comingIn).toBeUndefined();
      expect(m.lessons.length).toBeGreaterThanOrEqual(3);
      expect(m.lessons.some((l) => l.kind === 'worked_example')).toBe(true);
      expect(m.exercises.filter((e) => e.stage === 'guided').length).toBeGreaterThanOrEqual(2);
      // practice sets count as case work
      expect(m.exercises.filter((e) => e.stage === 'case').length + (m.practiceSets?.length ?? 0)).toBeGreaterThanOrEqual(2);
      for (const e of m.exercises) expect(e.id.startsWith(`${m.id}.`)).toBe(true);
    }
    for (const m of MODULES.slice(5)) expect(m.comingIn).toBeDefined();
    expect(MODULES.find((m) => m.id === 'm5')?.practiceSets?.map((p) => p.id)).toEqual(['ps.service-month']);
  });
});

describe.each(exercises.map((e) => [e.id, e] as const))('exercise %s', (_id, ex) => {
  it('is deterministic for a seed and varies across seeds', () => {
    expect(JSON.stringify(ex.build(42))).toBe(JSON.stringify(ex.build(42)));
    const variants = new Set(SEEDS.slice(0, 20).map((s) => JSON.stringify(ex.build(s).spec)));
    expect(variants.size).toBeGreaterThan(5);
  });

  it('builds valid instances whose model answer earns full marks (250 seeds)', () => {
    for (const seed of SEEDS) {
      const inst: ExerciseInstance = ex.build(seed);
      validate(inst, `${ex.id}#${seed}`);
      const g = gradeExercise(inst, modelAnswer(inst));
      expect(g.correct, `${ex.id}#${seed}: ${g.feedback.filter((f) => f.status === 'incorrect').map((f) => f.message).join(' | ')}`).toBe(true);
      expect(g.score).toBe(g.maxScore);
      if (ex.stage === 'case') expect(inst.hints).toEqual([]);
      else expect(inst.hints.length).toBeGreaterThan(0);
    }
  });

  it('marks an empty answer wrong, with explanations', () => {
    const inst = ex.build(7);
    const empty = { kind: inst.spec.kind, answers: {} } as ExerciseResponse;
    const g = gradeExercise(inst, empty);
    expect(g.correct).toBe(false);
    // Equation cells left blank mean "no change", which is right for some cells; everything else scores 0.
    if (inst.spec.kind === 'equation') expect(g.score).toBeLessThan(g.maxScore);
    else expect(g.score).toBe(0);
    expect(g.feedback.filter((f) => f.status === 'incorrect').length).toBeGreaterThan(0);
  });
});

function validate(inst: ExerciseInstance, where: string) {
  const s = inst.spec;
  const unique = (xs: string[]) => expect(new Set(xs).size, where).toBe(xs.length);
  switch (s.kind) {
    case 'choice':
      unique(s.questions.map((q) => q.id));
      for (const q of s.questions) {
        unique(q.choices.map((c) => c.id));
        expect(q.choices.some((c) => c.id === q.correct), where).toBe(true);
      }
      break;
    case 'classify':
      unique(s.items.map((i) => i.id));
      for (const i of s.items) expect(s.categories.some((c) => c.id === i.correct), where).toBe(true);
      break;
    case 'equation':
      for (const i of s.items) expect(i.assets, `${where} ${i.text}`).toBe(i.liabilities + i.equity);
      break;
    case 'numeric':
      for (const q of s.questions) {
        expect(Number.isFinite(q.answer), where).toBe(true);
        if (q.isMoney !== false) expect(Number.isSafeInteger(q.answer), where).toBe(true);
      }
      break;
    case 'journal': {
      const chart = chartFor(s.chartTemplate);
      expect(s.entries.length).toBeGreaterThan(0);
      for (const e of s.entries) {
        expect(e.date, where).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        const d = e.key.lines.reduce((t, l) => t + l.debit, 0);
        const c = e.key.lines.reduce((t, l) => t + l.credit, 0);
        expect(d, `${where} ${e.prompt}`).toBe(c);
        for (const l of e.key.lines) {
          const a = chart.get(l.accountId);
          expect(a, `${where} account ${l.accountId}`).toBeDefined();
          expect(a?.isActive && !a.isHeader).toBe(true);
          expect(Number.isSafeInteger(l.debit + l.credit) && l.debit + l.credit > 0, where).toBe(true);
        }
      }
      break;
    }
  }
}

describe('content details', () => {
  it('every visualizer step keeps the equation in balance', () => {
    const vis = M1_LESSONS.flatMap((l) => l.blocks).find((b) => b.t === 'visualizer');
    expect(vis && vis.t === 'visualizer' && vis.steps.every((s) => s.assets === s.liabilities + s.equity)).toBe(true);
  });

  it('module 2 datasets always balance with positive cash', () => {
    for (const seed of SEEDS) {
      const d = M2_TEST_HOOKS.dataset(rng(seed));
      const assets = d.assets.reduce((s, a) => s + a.amount, 0);
      const ni = d.revenue - d.expenses.reduce((s, e) => s + e.amount, 0);
      const le = d.liabilities.reduce((s, l) => s + l.amount, 0) + d.commonStock + d.beginningRe + ni - d.dividends;
      expect(assets).toBe(le);
      expect(d.assets[0]!.amount).toBeGreaterThanOrEqual(100000);
    }
  });

  it('a wrong journal answer is diagnosed, not just marked wrong', () => {
    const ex = exercises.find((e) => e.id === 'm3.journal')!;
    const inst = ex.build(11);
    if (inst.spec.kind !== 'journal') throw new Error('kind');
    const first = inst.spec.entries[0]!;
    const reversed = first.key.lines.map((l) => ({ accountId: l.accountId, debit: l.credit, credit: l.debit }));
    const g = gradeExercise(inst, { kind: 'journal', answers: { [first.id]: reversed } });
    expect(g.feedback.some((f) => f.code === 'JE_SIDE_REVERSED' && f.target === first.id)).toBe(true);
  });
});

describe('module 4 omitted-adjustment effects agree with the lesson table', () => {
  it('insurance expired forgotten: NI and assets overstated, liabilities unaffected', () => {
    const ex = exercises.find((e) => e.id === 'm4.case.omitted')!;
    for (const seed of SEEDS.slice(0, 60)) {
      const inst = ex.build(seed);
      if (inst.spec.kind !== 'classify') throw new Error('kind');
      for (const it of inst.spec.items.filter((i) => i.text.includes('insurance policy'))) {
        const expected = it.id.endsWith('-l') ? 'none' : 'over';
        expect(it.correct, it.text).toBe(expected);
      }
      for (const it of inst.spec.items.filter((i) => i.text.includes('worked') && i.text.includes('payday'))) {
        expect(it.correct, it.text).toBe(it.id.endsWith('-ni') ? 'over' : it.id.endsWith('-l') ? 'under' : 'none');
      }
    }
  });
});

describe('moduleProgress', () => {
  it('counts practice-set checkpoints as case work', () => {
    const m5 = MODULES.find((m) => m.id === 'm5')!;
    const done = { completed: new Set(m5.lessons.map((l) => l.id)), viewed: new Set(m5.lessons.map((l) => l.id)) };
    const allEx = new Map(m5.exercises.map((e) => [e.id, { best: 1 }]));
    expect(moduleProgress(m5, allEx, done).mastery).toBe('practiced'); // practice set not done yet
    const withPs = new Map([...allEx, ...['cp1', 'cp2', 'cp3', 'cp4'].map((cp) => [`ps.service-month.${cp}`, { best: 1 }] as const)]);
    expect(moduleProgress(m5, withPs, done)).toMatchObject({ mastery: 'mastered', percent: 1 });
  });

  const m3 = MODULES.find((m) => m.id === 'm3')!;
  const none = { completed: new Set<string>(), viewed: new Set<string>() };
  it('moves from not started to mastered', () => {
    expect(moduleProgress(m3, new Map(), none)).toMatchObject({ mastery: 'not_started', percent: 0 });
    expect(moduleProgress(m3, new Map(), { completed: new Set(), viewed: new Set(['m3.accounts']) }).mastery).toBe('learning');

    const allLessons = { completed: new Set(m3.lessons.map((l) => l.id)), viewed: new Set(m3.lessons.map((l) => l.id)) };
    const guided = new Map(m3.exercises.filter((e) => e.stage === 'guided').map((e) => [e.id, { best: 0.9 }]));
    expect(moduleProgress(m3, guided, allLessons).mastery).toBe('practiced');

    const all = new Map(m3.exercises.map((e) => [e.id, { best: 1 }]));
    expect(moduleProgress(m3, all, allLessons)).toMatchObject({ mastery: 'mastered', percent: 1 });

    const weakCase = new Map([...all, ['m3.case.tb', { best: 0.5 }]]);
    expect(moduleProgress(m3, weakCase, allLessons).mastery).toBe('practiced');
  });
});
