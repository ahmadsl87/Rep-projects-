import { describe, expect, it } from 'vitest';
import { AppDatabase } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';
import { join } from 'node:path';
import { tempDir, testNow } from './helpers';

const base = { moduleId: 'm3', stage: 'guided' as const, contentVersion: 1, seed: 42, response: { lines: [] }, hintsUsed: 0, startedAt: '2026-02-01T00:00:00Z' };

describe('AppDatabase', () => {
  it('creates a default local profile and lets the learner rename it', async () => {
    const db = await AppDatabase.open(new NodeSqliteDriver(), { now: testNow });
    expect(await db.profile()).toMatchObject({ id: 'local', displayName: 'Student', role: 'student', studentId: null });
    expect(await db.updateProfile({ displayName: '  Rana  ', studentId: '202312345' })).toMatchObject({ displayName: 'Rana', studentId: '202312345' });
    expect((await db.updateProfile({ displayName: '   ' })).displayName).toBe('Rana');
  });

  it('records attempts and reports best score per exercise', async () => {
    const db = await AppDatabase.open(new NodeSqliteDriver(), { now: testNow });
    await db.recordAttempt({ ...base, exerciseId: 'm3.je', score: 2, maxScore: 4 });
    await db.recordAttempt({ ...base, exerciseId: 'm3.je', score: 4, maxScore: 4, seed: 7 });
    await db.recordAttempt({ ...base, exerciseId: 'm3.tb', score: 1, maxScore: 3, stage: 'case' });
    const stats = await db.exerciseStats();
    expect(stats.get('m3.je')).toMatchObject({ attempts: 2, best: 1 });
    expect(stats.get('m3.tb')?.best).toBeCloseTo(1 / 3);
    const list = await db.attempts({ exerciseId: 'm3.je' });
    expect(list.map((a) => a.seed)).toEqual([42, 7]);
    expect(list[0]?.response).toEqual({ lines: [] });
    expect(await db.attempts({ moduleId: 'm3' })).toHaveLength(3);
  });

  it('rejects impossible scores', async () => {
    const db = await AppDatabase.open(new NodeSqliteDriver(), { now: testNow });
    await expect(db.recordAttempt({ ...base, exerciseId: 'x', score: 5, maxScore: 4 })).rejects.toThrow(RangeError);
    await expect(db.recordAttempt({ ...base, exerciseId: 'x', score: 0, maxScore: 0 })).rejects.toThrow(RangeError);
  });

  it('tracks lesson views and completion without losing the first view time', async () => {
    const db = await AppDatabase.open(new NodeSqliteDriver(), { now: testNow });
    await db.markLesson('m1.concepts', 'm1');
    const first = (await db.lessonStatus())[0];
    expect(first).toMatchObject({ lessonId: 'm1.concepts', completedAt: null });
    await db.markLesson('m1.concepts', 'm1', true);
    await db.markLesson('m1.concepts', 'm1', true);
    const after = (await db.lessonStatus())[0];
    expect(after?.firstViewedAt).toBe(first?.firstViewedAt);
    expect(after?.completedAt).not.toBeNull();
  });

  it('persists across reopen', async () => {
    const path = join(tempDir(), 'app.db');
    const db = await AppDatabase.open(new NodeSqliteDriver(path), { now: testNow });
    await db.recordAttempt({ ...base, exerciseId: 'm1.eq', score: 3, maxScore: 3 });
    await db.close();
    const again = await AppDatabase.open(new NodeSqliteDriver(path), { now: testNow });
    expect((await again.exerciseStats()).get('m1.eq')?.best).toBe(1);
    await again.close();
  });
});

describe('assignment storage (migration 2)', () => {
  it('stores packs, settings and assignment attempts', async () => {
    const { NodeSqliteDriver } = await import('../src/drivers/nodeSqlite');
    const { AppDatabase } = await import('../src');
    const db = await AppDatabase.open(new NodeSqliteDriver(':memory:'));
    await db.savePack({ id: 'p1', title: 'Week 1', json: '{}' });
    await db.savePack({ id: 'p1', title: 'Week 1 (updated)', json: '{"v":2}' });
    expect((await db.packs()).map((p) => p.title)).toEqual(['Week 1 (updated)']);
    await db.setSetting('instructor.password', 'hash');
    expect(await db.setting('instructor.password')).toBe('hash');
    await db.setSetting('instructor.password', null);
    expect(await db.setting('instructor.password')).toBeNull();
    await db.recordAttempt({ exerciseId: 'm1.x', moduleId: 'm1', stage: 'case', contentVersion: 1, seed: 1, response: {}, score: 1, maxScore: 2, hintsUsed: 0, startedAt: '2026-01-01T00:00:00Z', packId: 'p1', assignmentId: 'a1' });
    await db.recordAttempt({ exerciseId: 'm1.x', moduleId: 'm1', stage: 'case', contentVersion: 1, seed: 1, response: {}, score: 2, maxScore: 2, hintsUsed: 0, startedAt: '2026-01-01T00:00:00Z' });
    const mine = await db.attempts({ packId: 'p1', assignmentId: 'a1' });
    expect(mine.map((a) => [a.score, a.assignmentId])).toEqual([[1, 'a1']]);
    await db.removePack('p1');
    expect(await db.packs()).toEqual([]);
    expect(await db.attempts({ exerciseId: 'm1.x' })).toHaveLength(2);
  });
});
