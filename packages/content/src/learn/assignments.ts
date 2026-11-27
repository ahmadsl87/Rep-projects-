/**
 * Instructor assignments (M12).
 *
 * An instructor builds an **assignment pack**: assignments with due dates, the
 * exercises in each (built-in exercises with a fixed version/seed, or the
 * instructor's own problems), how many attempts are allowed, and when
 * solutions are revealed. The pack is a JSON file the instructor gives to
 * students; students import it and submit a results CSV.
 *
 * Security model (deterrence, not protection — see docs/INSTRUCTOR.md):
 * - Answer keys of custom problems are sealed with AES-GCM so they cannot be
 *   read by opening the file in a text editor.
 * - The pack and every results row carry an HMAC so edits are detected.
 * - Both use a key derived from a secret built into LedgerLab and the pack id.
 *   Anyone who extracts the secret from the app can forge or open packs, so
 *   this deters casual cheating but is not cryptographic protection against a
 *   determined student. For high-stakes assessment, grade from attempts in a
 *   proctored setting.
 */
import { gradeExercise } from './grade';
import type { Block, Exercise, ExerciseInstance, ExerciseResponse, ExerciseSpec, ModuleId } from './types';
import type { Grade } from '@ledgerlab/grader';
import type { Minor } from '@ledgerlab/engine';

export type RevealPolicy = 'after_due' | 'never' | 'always';

export interface AssignmentItem {
  exerciseId: string;
  /** Fixed version so every student gets the same problem (or a per-student seed if null). */
  seed: number | null;
}

export interface Assignment {
  id: string;
  title: string;
  /** Last day to submit (inclusive, local date). */
  dueDate: string;
  items: AssignmentItem[];
  /** null = unlimited. */
  attemptsAllowed: number | null;
  reveal: RevealPolicy;
}

/** An instructor-written problem. `sealed` holds the encrypted {intro, spec}. */
export interface CustomExerciseRecord {
  id: string;
  title: string;
  moduleId: ModuleId;
  summary: string;
  sealed: string;
}

export interface CustomExerciseDraft {
  id: string;
  title: string;
  moduleId: ModuleId;
  summary: string;
  intro: Block[];
  spec: ExerciseSpec;
}

export interface AssignmentPack {
  format: 'ledgerlab.pack';
  version: 1;
  id: string;
  title: string;
  course: string;
  instructor: string;
  createdAt: string;
  assignments: Assignment[];
  customExercises: CustomExerciseRecord[];
  signature: string;
}

export class PackError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PackError';
  }
}

// ── Crypto (WebCrypto: browsers, the desktop webview and Node 20+) ──

/** Built into the app. Deterrence only (see the module comment). */
const APP_SECRET = 'LedgerLab/assignment-pack/v1/7f3c9e21-5b84-4d6a-a0f2-c1e8d4b7a935';
const enc = new TextEncoder();
const subtle = () => {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new PackError('This system does not provide the Web Crypto API.');
  return s;
};
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function packKeyBytes(packId: string): Promise<ArrayBuffer> {
  return subtle().digest('SHA-256', enc.encode(`${APP_SECRET}|${packId}`));
}
async function hmacKey(packId: string): Promise<CryptoKey> {
  return subtle().importKey('raw', (await packKeyBytes(packId)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
async function aesKey(packId: string): Promise<CryptoKey> {
  const raw = new Uint8Array(await subtle().digest('SHA-256', enc.encode(`aes|${APP_SECRET}|${packId}`)));
  return subtle().importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function hmac(packId: string, text: string): Promise<string> {
  return b64(new Uint8Array(await subtle().sign('HMAC', await hmacKey(packId), enc.encode(text))));
}

/** Canonical JSON: keys sorted, so the signature does not depend on key order. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as object)
      .filter((k) => (value as Record<string, unknown>)[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function sealExercise(packId: string, draft: CustomExerciseDraft): Promise<CustomExerciseRecord> {
  validateDraft(draft);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = await subtle().encrypt({ name: 'AES-GCM', iv }, await aesKey(packId), enc.encode(JSON.stringify({ intro: draft.intro, spec: draft.spec })));
  return { id: draft.id, title: draft.title, moduleId: draft.moduleId, summary: draft.summary, sealed: `${b64(iv)}.${b64(new Uint8Array(data))}` };
}

export async function unsealExercise(packId: string, rec: CustomExerciseRecord): Promise<{ intro: Block[]; spec: ExerciseSpec }> {
  const [iv, data] = rec.sealed.split('.');
  if (!iv || !data) throw new PackError(`Problem “${rec.title}” is damaged.`);
  try {
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(packId), unb64(data));
    return JSON.parse(new TextDecoder().decode(plain)) as { intro: Block[]; spec: ExerciseSpec };
  } catch {
    throw new PackError(`Problem “${rec.title}” could not be opened: the pack was changed or is damaged.`);
  }
}

// ── Packs ──────────────────────────────────────────────────────────

export async function signPack(pack: Omit<AssignmentPack, 'signature'>): Promise<AssignmentPack> {
  return { ...pack, signature: await hmac(pack.id, canonical(pack)) };
}

/** Parse and check a pack file. Throws PackError with a plain-language reason. */
export async function readPack(text: string, knownExerciseIds: ReadonlySet<string>): Promise<AssignmentPack> {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new PackError('This is not an assignment pack (it is not valid JSON).');
  }
  const p = raw as Partial<AssignmentPack>;
  if (p.format !== 'ledgerlab.pack') throw new PackError('This is not a LedgerLab assignment pack.');
  if (p.version !== 1) throw new PackError(`This pack was made by a newer version of LedgerLab (pack version ${String(p.version)}).`);
  if (typeof p.id !== 'string' || typeof p.signature !== 'string' || !Array.isArray(p.assignments) || !Array.isArray(p.customExercises)) throw new PackError('The pack is incomplete.');
  const { signature, ...rest } = p as AssignmentPack;
  if ((await hmac(p.id, canonical(rest))) !== signature) throw new PackError('The pack was changed after the instructor created it, so it cannot be used. Ask your instructor for the original file.');
  const custom = new Set(p.customExercises.map((c) => c.id));
  for (const a of p.assignments) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(a.dueDate)) throw new PackError(`Assignment “${a.title}” has an invalid due date.`);
    for (const it of a.items) if (!knownExerciseIds.has(it.exerciseId) && !custom.has(it.exerciseId)) throw new PackError(`Assignment “${a.title}” uses exercise ${it.exerciseId}, which this version of LedgerLab does not have. Update LedgerLab.`);
  }
  return p as AssignmentPack;
}

function validateDraft(d: CustomExerciseDraft): void {
  if (!d.title.trim()) throw new PackError('Give the problem a title.');
  if (!d.id.startsWith('custom.')) throw new PackError('Custom problem ids start with “custom.”.');
  const s = d.spec;
  if (s.kind === 'numeric') {
    if (s.questions.length === 0) throw new PackError(`“${d.title}”: add at least one question.`);
    for (const q of s.questions) if (!q.label.trim() || !Number.isFinite(q.answer)) throw new PackError(`“${d.title}”: every question needs a label and an answer.`);
  } else if (s.kind === 'journal') {
    if (s.entries.length === 0) throw new PackError(`“${d.title}”: add at least one entry.`);
    for (const e of s.entries) {
      const dr = e.key.lines.reduce((x, l) => x + l.debit, 0);
      const cr = e.key.lines.reduce((x, l) => x + l.credit, 0);
      if (e.key.lines.length < 2 || dr !== cr || dr === 0) throw new PackError(`“${d.title}”: the answer key for “${e.prompt}” must balance (debits ${dr / 100} vs credits ${cr / 100}).`);
    }
  } else {
    throw new PackError('Custom problems can be numeric questions or journal entries.');
  }
}

/** Turn a custom problem into a normal Exercise (it is always case work: no hints). */
export function customExercise(rec: CustomExerciseRecord, opened: { intro: Block[]; spec: ExerciseSpec }): Exercise {
  return {
    id: rec.id,
    moduleId: rec.moduleId,
    stage: 'case',
    title: rec.title,
    summary: rec.summary,
    version: 1,
    build: (): ExerciseInstance => ({ intro: opened.intro, spec: opened.spec, hints: [] }),
  };
}

// ── Taking an assignment ───────────────────────────────────────────

/** Whether answers and solutions may be shown for this assignment today. */
export function solutionsRevealed(a: Pick<Assignment, 'reveal' | 'dueDate'>, today: string): boolean {
  return a.reveal === 'always' || (a.reveal === 'after_due' && today > a.dueDate);
}

/**
 * Feedback while keys are locked: say which items are right or wrong, but
 * never the expected answer.
 */
export function lockFeedback(g: Grade): Grade {
  const seen = new Set<string>();
  const feedback = g.feedback.flatMap((f) => {
    if (f.status === 'info') return f.code === 'JE_HEADER' || f.code.endsWith('_PARTIAL') ? [f] : [];
    const key = `${f.target ?? ''}|${f.status}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ ...f, code: f.status === 'correct' ? 'LOCKED_OK' : 'LOCKED_WRONG', message: f.status === 'correct' ? 'Correct.' : 'Not correct yet. The answer key is locked until your instructor releases it.' }];
  });
  return { ...g, feedback };
}

export function gradeLocked(instance: ExerciseInstance, response: ExerciseResponse, locked: boolean, format?: (m: Minor) => string): Grade {
  const g = gradeExercise(instance, response, format);
  return locked ? lockFeedback(g) : g;
}

// ── Results ────────────────────────────────────────────────────────

export interface ResultRow {
  packId: string;
  assignmentId: string;
  assignment: string;
  exerciseId: string;
  student: string;
  studentId: string;
  bestScore: number;
  maxScore: number;
  attempts: number;
  lastSubmitted: string;
  late: boolean;
}

export const RESULT_COLUMNS = ['pack_id', 'assignment_id', 'assignment', 'exercise_id', 'student', 'student_id', 'best_score', 'max_score', 'percent', 'attempts', 'last_submitted', 'late', 'check'] as const;

const rowText = (r: ResultRow) => [r.packId, r.assignmentId, r.exerciseId, r.student, r.studentId, r.bestScore, r.maxScore, r.attempts, r.lastSubmitted, r.late ? 1 : 0].join('|');

const csvCell = (v: string | number) => {
  const s = String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export async function resultsCsv(rows: ResultRow[]): Promise<string> {
  const lines = [RESULT_COLUMNS.join(',')];
  for (const r of rows) {
    const check = (await hmac(r.packId, rowText(r))).slice(0, 16);
    lines.push([r.packId, r.assignmentId, r.assignment, r.exerciseId, r.student, r.studentId, r.bestScore, r.maxScore, Math.round((r.bestScore / r.maxScore) * 1000) / 10, r.attempts, r.lastSubmitted, r.late ? 'yes' : 'no', check].map(csvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i] as string;
    if (q) {
      if (c === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((x) => x !== ''));
}

/** Instructor side: read a results CSV and check every row. */
export async function verifyResults(text: string): Promise<{ rows: (ResultRow & { valid: boolean })[]; problems: string[] }> {
  const all = parseCsv(text.replace(/^﻿/, ''));
  const head = all.shift() ?? [];
  if (head.join(',') !== RESULT_COLUMNS.join(',')) return { rows: [], problems: ['This is not a LedgerLab results file (the columns do not match).'] };
  const unq = (s: string) => (s.startsWith("'") && /^'[=+\-@\t\r]/.test(s) ? s.slice(1) : s);
  const rows: (ResultRow & { valid: boolean })[] = [];
  for (const c of all) {
    const r: ResultRow = { packId: unq(c[0] ?? ''), assignmentId: unq(c[1] ?? ''), assignment: unq(c[2] ?? ''), exerciseId: unq(c[3] ?? ''), student: unq(c[4] ?? ''), studentId: unq(c[5] ?? ''), bestScore: Number(c[6]), maxScore: Number(c[7]), attempts: Number(c[9]), lastSubmitted: unq(c[10] ?? ''), late: c[11] === 'yes' };
    const valid = (await hmac(r.packId, rowText(r))).slice(0, 16) === c[12];
    rows.push({ ...r, valid });
  }
  const bad = rows.filter((r) => !r.valid).length;
  return { rows, problems: bad ? [`${bad} row${bad === 1 ? ' was' : 's were'} changed after export (check code does not match).`] : [] };
}

// ── Instructor password (PBKDF2-SHA-256) ───────────────────────────

const ITERATIONS = 210_000;

export async function hashPassword(password: string, iterations = ITERATIONS): Promise<string> {
  if (password.length < 8) throw new PackError('Use at least 8 characters.');
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const key = await subtle().importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
  return `pbkdf2-sha256$${iterations}$${b64(salt)}$${b64(bits)}`;
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [alg, it, salt, hash] = stored.split('$');
  if (alg !== 'pbkdf2-sha256' || !it || !salt || !hash) return false;
  const key = await subtle().importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(salt), iterations: Number(it) }, key, 256));
  const expected = unb64(hash);
  let diff = bits.length ^ expected.length;
  for (let i = 0; i < bits.length; i++) diff |= (bits[i] as number) ^ (expected[i] ?? 0);
  return diff === 0;
}
