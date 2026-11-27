import { describe, expect, it } from 'vitest';
import { checkPassword, customExercise, exerciseById, gradeLocked, hashPassword, MODULES, modelAnswer, readPack, resultsCsv, sealExercise, signPack, solutionsRevealed, unsealExercise, verifyResults, type CustomExerciseDraft } from '../src';

const ids = new Set(MODULES.flatMap((m) => m.exercises.map((e) => e.id)));
const draft: CustomExerciseDraft = {
  id: 'custom.q1',
  title: 'Accrue wages',
  moduleId: 'm4',
  summary: 'Instructor problem',
  intro: [{ t: 'p', text: 'Employees earned $1,200 not yet paid.' }],
  spec: { kind: 'journal', chartTemplate: 'service', entries: [{ id: 'e1', date: '2026-01-31', prompt: 'Accrue wages.', key: { lines: [{ accountId: 'wages_expense', debit: 120000, credit: 0 }, { accountId: 'wages_payable', debit: 0, credit: 120000 }] } }] },
};

async function makePack() {
  const custom = await sealExercise('pack-1', draft);
  return signPack({
    format: 'ledgerlab.pack',
    version: 1,
    id: 'pack-1',
    title: 'Week 3',
    course: 'ACC 201',
    instructor: 'Instructor',
    createdAt: '2026-09-01T00:00:00Z',
    assignments: [{ id: 'a1', title: 'Adjusting entries', dueDate: '2026-09-15', items: [{ exerciseId: 'm4.case.entries', seed: 42 }, { exerciseId: 'custom.q1', seed: null }], attemptsAllowed: 2, reveal: 'after_due' }],
    customExercises: [custom],
  });
}

describe('assignment packs', () => {
  it('round-trips, and sealed keys are not readable as text', async () => {
    const pack = await makePack();
    const text = JSON.stringify(pack, null, 2);
    expect(text).not.toContain('wages_payable');
    const read = await readPack(text, new Set([...ids, 'm4.case.entries']));
    const ex = customExercise(read.customExercises[0]!, await unsealExercise(read.id, read.customExercises[0]!));
    const inst = ex.build(0);
    expect(gradeLocked(inst, modelAnswer(inst), true).correct).toBe(true);
  });
  it('rejects a pack that was edited', async () => {
    const pack = await makePack();
    const edited = { ...pack, assignments: [{ ...pack.assignments[0]!, attemptsAllowed: 99 }] };
    await expect(readPack(JSON.stringify(edited), new Set([...ids, 'm4.case.entries']))).rejects.toThrow(/changed after the instructor created it/);
  });
  it('rejects unknown exercises and other files', async () => {
    await expect(readPack('{"a":1}', ids)).rejects.toThrow(/not a LedgerLab assignment pack/);
    await expect(readPack(JSON.stringify(await makePack()), new Set())).rejects.toThrow(/does not have/);
  });
  it('locked feedback never shows the answer', async () => {
    const ex = exerciseById('m7.notes')!;
    const inst = ex.build(7);
    const g = gradeLocked(inst, { kind: 'numeric', answers: {} }, true);
    expect(g.correct).toBe(false);
    for (const f of g.feedback) expect(f.message).not.toMatch(/answer is|\$\d/);
    expect(gradeLocked(inst, { kind: 'numeric', answers: {} }, false).feedback.some((f) => /answer is/.test(f.message))).toBe(true);
  });
  it('reveal policy', () => {
    expect(solutionsRevealed({ reveal: 'after_due', dueDate: '2026-09-15' }, '2026-09-15')).toBe(false);
    expect(solutionsRevealed({ reveal: 'after_due', dueDate: '2026-09-15' }, '2026-09-16')).toBe(true);
    expect(solutionsRevealed({ reveal: 'never', dueDate: '2026-09-15' }, '2030-01-01')).toBe(false);
  });
});

describe('results CSV', () => {
  const row = { packId: 'pack-1', assignmentId: 'a1', assignment: 'Adjusting, entries', exerciseId: 'm4.case.entries', student: 'Sam Student', studentId: '2026001', bestScore: 3, maxScore: 4, attempts: 2, lastSubmitted: '2026-09-14T10:00:00Z', late: false };
  it('verifies untouched rows and flags edits', async () => {
    const csv = await resultsCsv([row]);
    expect((await verifyResults(csv)).rows[0]!.valid).toBe(true);
    const edited = csv.replace(',3,4,75,', ',4,4,100,');
    const v = await verifyResults(edited);
    expect(v.rows[0]!.valid).toBe(false);
    expect(v.problems[0]).toMatch(/changed after export/);
  });
});

describe('instructor password', () => {
  it('hashes with PBKDF2 and checks', async () => {
    const h = await hashPassword('correct horse', 1000);
    expect(h).toMatch(/^pbkdf2-sha256\$1000\$/);
    expect(await checkPassword('correct horse', h)).toBe(true);
    expect(await checkPassword('wrong horse', h)).toBe(false);
    await expect(hashPassword('short')).rejects.toThrow(/8 characters/);
  });
});
