/**
 * Progress and mastery per module, from lesson status and best exercise scores.
 *
 *   not started  nothing opened yet
 *   learning     something started
 *   practiced    all lessons completed and every guided exercise ≥ 80%
 *   mastered     practiced, and every case exercise ≥ 80%
 */
import type { LearnModule } from './types';

export type Mastery = 'not_started' | 'learning' | 'practiced' | 'mastered';

export interface ModuleProgress {
  moduleId: string;
  lessonsCompleted: number;
  lessonsTotal: number;
  guidedBest: number[];
  caseBest: number[];
  /** 0..1, lessons and exercises weighted equally. */
  percent: number;
  mastery: Mastery;
}

export const MASTERY_THRESHOLD = 0.8;

export function moduleProgress(
  module: LearnModule,
  bestScores: ReadonlyMap<string, { best: number }>,
  lessons: { completed: ReadonlySet<string>; viewed: ReadonlySet<string> },
): ModuleProgress {
  const lessonsTotal = module.lessons.length;
  const lessonsCompleted = module.lessons.filter((l) => lessons.completed.has(l.id)).length;
  const best = (id: string) => bestScores.get(id)?.best ?? 0;
  const guided = module.exercises.filter((e) => e.stage === 'guided');
  const cases = module.exercises.filter((e) => e.stage === 'case');
  const guidedBest = guided.map((e) => best(e.id));
  // A practice set scores the average of its checkpoints' best results.
  const practiceBest = (module.practiceSets ?? []).map((ps) => ps.checkpoints.reduce((sum, cp) => sum + best(`${ps.id}.${cp.id}`), 0) / ps.checkpoints.length);
  const caseBest = [...cases.map((e) => best(e.id)), ...practiceBest];
  const parts = lessonsTotal + guided.length + caseBest.length;
  const percent = parts === 0 ? 0 : (lessonsCompleted + guidedBest.reduce((s, b) => s + b, 0) + caseBest.reduce((s, b) => s + b, 0)) / parts;

  const started =
    module.lessons.some((l) => lessons.viewed.has(l.id)) ||
    module.exercises.some((e) => bestScores.has(e.id)) ||
    (module.practiceSets ?? []).some((ps) => ps.checkpoints.some((cp) => bestScores.has(`${ps.id}.${cp.id}`)));
  const practiced = lessonsCompleted === lessonsTotal && guidedBest.every((b) => b >= MASTERY_THRESHOLD);
  const mastered = practiced && caseBest.every((b) => b >= MASTERY_THRESHOLD);
  const mastery: Mastery = parts === 0 || !started ? 'not_started' : mastered ? 'mastered' : practiced ? 'practiced' : 'learning';
  return { moduleId: module.id, lessonsCompleted, lessonsTotal, guidedBest, caseBest, percent, mastery };
}
