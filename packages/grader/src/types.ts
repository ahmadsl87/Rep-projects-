/** Shared result types for every grader. */

export type FeedbackStatus = 'correct' | 'incorrect' | 'info';

export interface Feedback {
  status: FeedbackStatus;
  /** Stable code, e.g. "JE_SIDE_REVERSED", for analytics and translation. */
  code: string;
  /** Plain-language explanation shown to the student. */
  message: string;
  /** Item, question or account the feedback is about. */
  target?: string;
}

export interface Grade {
  score: number;
  maxScore: number;
  /** True only for a fully correct answer. */
  correct: boolean;
  feedback: Feedback[];
}

export const ok = (code: string, message: string, target?: string): Feedback => ({ status: 'correct', code, message, ...(target !== undefined && { target }) });
export const bad = (code: string, message: string, target?: string): Feedback => ({ status: 'incorrect', code, message, ...(target !== undefined && { target }) });
export const info = (code: string, message: string, target?: string): Feedback => ({ status: 'info', code, message, ...(target !== undefined && { target }) });

/** Combine several grades (e.g. the entries of a multi-entry exercise). */
export function combine(grades: Grade[]): Grade {
  return {
    score: grades.reduce((s, g) => s + g.score, 0),
    maxScore: grades.reduce((s, g) => s + g.maxScore, 0),
    correct: grades.every((g) => g.correct),
    feedback: grades.flatMap((g) => g.feedback),
  };
}
