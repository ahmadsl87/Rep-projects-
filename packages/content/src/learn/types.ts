/**
 * The learning model. Lessons are structured blocks (not HTML or Markdown),
 * so the app renders them consistently, they can be translated, and worked
 * examples can show real journal entries. Exercises are generated from a
 * seed, so every student can get a different version with the same skills.
 */
import type { ChoiceQuestion, ClassifyItem, EquationItem, JournalKey, NumericQuestion } from '@ledgerlab/grader';
import type { ChartTemplateId } from '../coa/charts';

/** Inline text supports **bold** only. */
export type Block =
  | { t: 'h'; text: string }
  | { t: 'p'; text: string }
  | { t: 'list'; items: string[]; ordered?: boolean }
  | { t: 'callout'; tone: 'key' | 'tip' | 'warn'; title?: string; text: string }
  | { t: 'table'; head: string[]; rows: string[][]; numeric?: number[]; caption?: string }
  /** A journal entry; amounts in minor units; account names as shown. */
  | { t: 'entry'; caption?: string; date?: string; lines: { account: string; debit?: number; credit?: number }[]; memo?: string }
  /** Accounting-equation table; amounts are changes in minor units. */
  | { t: 'equation'; rows: { label: string; assets: number; liabilities: number; equity: number }[]; showTotals?: boolean }
  /** T-accounts side by side; amounts in minor units. */
  | { t: 'taccounts'; accounts: { name: string; debits: number[]; credits: number[] }[] }
  /** Interactive accounting-equation visualizer. */
  | { t: 'visualizer'; company: string; steps: VisualizerStep[] }
  /** Worked example: steps revealed one at a time. */
  | { t: 'steps'; steps: { title: string; body: Block[] }[] };

export interface VisualizerStep {
  text: string;
  assets: number;
  liabilities: number;
  equity: number;
  explain: string;
}

export interface Lesson {
  id: string;
  moduleId: string;
  kind: 'concept' | 'worked_example';
  title: string;
  minutes: number;
  blocks: Block[];
}

export type ExerciseSpec =
  | { kind: 'choice'; questions: ChoiceQuestion[] }
  | { kind: 'classify'; categories: { id: string; label: string }[]; items: ClassifyItem[] }
  | { kind: 'equation'; items: EquationItem[] }
  | { kind: 'journal'; chartTemplate: ChartTemplateId; entries: JournalTask[] }
  | { kind: 'numeric'; questions: NumericQuestion[] };

export interface JournalTask {
  id: string;
  date: string;
  prompt: string;
  key: JournalKey;
}

export interface ExerciseInstance {
  /** Shown above the exercise: instructions and any data. */
  intro: Block[];
  spec: ExerciseSpec;
  /** Step-by-step hints (guided practice only). */
  hints: string[];
}

export interface Exercise {
  id: string;
  moduleId: string;
  /** guided: hints and solutions available; case: independent work. */
  stage: 'guided' | 'case';
  title: string;
  summary: string;
  /** Increase when the generator changes, so old attempts can be told apart. */
  version: number;
  build(seed: number): ExerciseInstance;
}

export type ModuleId = 'm1' | 'm2' | 'm3' | 'm4' | 'm5' | 'm6' | 'm7' | 'm8' | 'm9' | 'm10' | 'm11' | 'm12' | 'm13' | 'm14' | 'appA';

export interface LearnModule {
  id: ModuleId;
  /** Display number ("1" … "14", "A"). */
  number: string;
  title: string;
  summary: string;
  /** Textbook chapter this module supports (per the course plan). */
  chapter: string;
  topics: string[];
  /** Build step that delivers it, when not yet available. */
  comingIn?: string;
  lessons: Lesson[];
  exercises: Exercise[];
  /** Comprehensive practice sets run in a company file (count as case work). */
  practiceSets?: import('./practiceSet').PracticeSet[];
}

// ── Responses (what the student submits) ──────────────────────────

export type ExerciseResponse =
  | { kind: 'choice'; answers: Record<string, string | undefined> }
  | { kind: 'classify'; answers: Record<string, string | undefined> }
  | { kind: 'equation'; answers: Record<string, { assets?: number; liabilities?: number; equity?: number } | undefined> }
  | { kind: 'journal'; answers: Record<string, { accountId: string; debit: number; credit: number }[] | undefined> }
  | { kind: 'numeric'; answers: Record<string, number | null | undefined> };
