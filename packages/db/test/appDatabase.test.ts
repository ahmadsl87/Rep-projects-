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
