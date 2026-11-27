/** The app database: the learner's profile, lesson status and exercise attempts. */
import type { SqlDriver } from './driver';
import { uuidv7 } from './ids';
import { migrate } from './migrate';
import { APP_MIGRATIONS } from './migrations/app';

export interface Profile {
  id: string;
  displayName: string;
  studentId: string | null;
  role: 'student' | 'instructor';
}

export interface LessonStatus {
  lessonId: string;
  moduleId: string;
  firstViewedAt: string;
  completedAt: string | null;
}

export interface AttemptInput {
  exerciseId: string;
  moduleId: string;
  stage: 'guided' | 'case';
  contentVersion: number;
  seed: number;
  response: unknown;
  score: number;
  maxScore: number;
  hintsUsed: number;
  startedAt: string;
  /** Set when the attempt was made for an assignment. */
  packId?: string;
  assignmentId?: string;
}

export interface StoredPack {
  id: string;
  title: string;
  json: string;
  importedAt: string;
}

export interface AttemptRecord extends AttemptInput {
  id: string;
  submittedAt: string;
}

export interface ExerciseStats {
  exerciseId: string;
  attempts: number;
  /** Best score as a fraction 0..1. */
  best: number;
  lastAt: string;
}

const LOCAL_PROFILE = 'local';

export class AppDatabase {
  private constructor(
    readonly driver: SqlDriver,
    private readonly now: () => string,
    private readonly newId: () => string,
  ) {}

  static async open(driver: SqlDriver, options: { now?: () => string; newId?: () => string } = {}): Promise<AppDatabase> {
    const db = new AppDatabase(driver, options.now ?? (() => new Date().toISOString()), options.newId ?? (() => uuidv7()));
    await migrate(driver, APP_MIGRATIONS, db.now);
    await driver.run("INSERT OR IGNORE INTO profiles (id, display_name, role, created_at) VALUES (?, 'Student', 'student', ?)", [LOCAL_PROFILE, db.now()]);
    return db;
  }

  async profile(): Promise<Profile> {
    const rows = await this.driver.query<{ id: string; display_name: string; student_id: string | null; role: Profile['role'] }>('SELECT * FROM profiles WHERE id = ?', [LOCAL_PROFILE]);
    const r = rows[0];
    if (!r) throw new Error('profile missing');
    return { id: r.id, displayName: r.display_name, studentId: r.student_id, role: r.role };
  }

  async updateProfile(patch: { displayName?: string; studentId?: string | null }): Promise<Profile> {
    const p = await this.profile();
    await this.driver.run('UPDATE profiles SET display_name = ?, student_id = ? WHERE id = ?', [
      (patch.displayName ?? p.displayName).trim() || p.displayName,
      patch.studentId === undefined ? p.studentId : patch.studentId?.trim() || null,
      LOCAL_PROFILE,
    ]);
    return this.profile();
  }

  /** Record that a lesson was opened; pass `completed` when the learner finishes it. */
  async markLesson(lessonId: string, moduleId: string, completed = false): Promise<void> {
    const at = this.now();
    await this.driver.batch([
      {
        sql: 'INSERT OR IGNORE INTO lesson_status (profile_id, lesson_id, module_id, first_viewed_at) VALUES (?, ?, ?, ?)',
        params: [LOCAL_PROFILE, lessonId, moduleId, at],
      },
      ...(completed
        ? [{ sql: 'UPDATE lesson_status SET completed_at = COALESCE(completed_at, ?) WHERE profile_id = ? AND lesson_id = ?', params: [at, LOCAL_PROFILE, lessonId] }]
        : []),
    ]);
  }

  async lessonStatus(): Promise<LessonStatus[]> {
    const rows = await this.driver.query<{ lesson_id: string; module_id: string; first_viewed_at: string; completed_at: string | null }>(
      'SELECT lesson_id, module_id, first_viewed_at, completed_at FROM lesson_status WHERE profile_id = ?',
      [LOCAL_PROFILE],
    );
    return rows.map((r) => ({ lessonId: r.lesson_id, moduleId: r.module_id, firstViewedAt: r.first_viewed_at, completedAt: r.completed_at }));
  }

  async recordAttempt(a: AttemptInput): Promise<AttemptRecord> {
    if (!(a.maxScore > 0) || a.score < 0 || a.score > a.maxScore) throw new RangeError('score must be between 0 and maxScore, and maxScore must be positive');
    const rec: AttemptRecord = { ...a, id: this.newId(), submittedAt: this.now() };
    await this.driver.run(
      `INSERT INTO attempts (id, profile_id, exercise_id, module_id, stage, content_version, seed, response_json, score, max_score, hints_used, started_at, submitted_at, pack_id, assignment_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [rec.id, LOCAL_PROFILE, a.exerciseId, a.moduleId, a.stage, a.contentVersion, a.seed, JSON.stringify(a.response), a.score, a.maxScore, a.hintsUsed, a.startedAt, rec.submittedAt, a.packId ?? null, a.assignmentId ?? null],
    );
    return rec;
  }

  async attempts(filter: { exerciseId?: string; moduleId?: string; packId?: string; assignmentId?: string } = {}): Promise<AttemptRecord[]> {
    const where = ['profile_id = ?'];
    const params: string[] = [LOCAL_PROFILE];
    if (filter.exerciseId) {
      where.push('exercise_id = ?');
      params.push(filter.exerciseId);
    }
    if (filter.moduleId) {
      where.push('module_id = ?');
      params.push(filter.moduleId);
    }
    if (filter.packId) {
      where.push('pack_id = ?');
      params.push(filter.packId);
    }
    if (filter.assignmentId) {
      where.push('assignment_id = ?');
      params.push(filter.assignmentId);
    }
    const rows = await this.driver.query<Record<string, string | number>>(`SELECT * FROM attempts WHERE ${where.join(' AND ')} ORDER BY submitted_at, id`, params);
    return rows.map((r) => ({
      id: r.id as string,
      exerciseId: r.exercise_id as string,
      moduleId: r.module_id as string,
      stage: r.stage as AttemptRecord['stage'],
      contentVersion: r.content_version as number,
      seed: r.seed as number,
      response: JSON.parse(r.response_json as string) as unknown,
      score: r.score as number,
      maxScore: r.max_score as number,
      hintsUsed: r.hints_used as number,
      startedAt: r.started_at as string,
      submittedAt: r.submitted_at as string,
      ...(r.pack_id ? { packId: r.pack_id as string } : {}),
      ...(r.assignment_id ? { assignmentId: r.assignment_id as string } : {}),
    }));
  }

  /** Per-exercise best score (fraction), attempt count and last attempt time. */
  async exerciseStats(): Promise<Map<string, ExerciseStats>> {
    const rows = await this.driver.query<{ exercise_id: string; n: number; best: number; last_at: string }>(
      `SELECT exercise_id, COUNT(*) AS n, MAX(score / max_score) AS best, MAX(submitted_at) AS last_at
       FROM attempts WHERE profile_id = ? GROUP BY exercise_id`,
      [LOCAL_PROFILE],
    );
    return new Map(rows.map((r) => [r.exercise_id, { exerciseId: r.exercise_id, attempts: r.n, best: r.best, lastAt: r.last_at }]));
  }

  // ── Assignment packs (verified by the caller before saving) ──────

  async savePack(p: { id: string; title: string; json: string }): Promise<void> {
    await this.driver.run('INSERT INTO packs (id, title, json, imported_at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET title = excluded.title, json = excluded.json, imported_at = excluded.imported_at', [p.id, p.title, p.json, this.now()]);
  }

  async packs(): Promise<StoredPack[]> {
    const rows = await this.driver.query<{ id: string; title: string; json: string; imported_at: string }>('SELECT * FROM packs ORDER BY imported_at');
    return rows.map((r) => ({ id: r.id, title: r.title, json: r.json, importedAt: r.imported_at }));
  }

  /** Remove a pack. Attempts made for it are kept (they remain in the history). */
  async removePack(id: string): Promise<void> {
    await this.driver.run('DELETE FROM packs WHERE id = ?', [id]);
  }

  async setting(key: string): Promise<string | null> {
    const rows = await this.driver.query<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
    return rows[0]?.value ?? null;
  }

  async setSetting(key: string, value: string | null): Promise<void> {
    if (value === null) await this.driver.run('DELETE FROM settings WHERE key = ?', [key]);
    else await this.driver.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
  }

  async close(): Promise<void> {
    await this.driver.close();
  }
}
