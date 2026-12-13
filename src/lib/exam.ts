import { arrange, type RandomSource, type StudyOrder } from './shuffle';
import type { Card } from './types';

/**
 * A mock exam: answer a batch of cards in writing without seeing the answers,
 * then grade each answer against the card. Batches are consecutive slices of
 * one pool (shuffled unless the exam is sequential), so continuing never
 * repeats a card.
 */

/** Internal score, 0–4. The UI shows it as 1–5. */
export type ExamScore = 0 | 1 | 2 | 3 | 4;

export const EXAM_SCORES: readonly ExamScore[] = [0, 1, 2, 3, 4];

export const SCORE_LABELS: Record<ExamScore, string> = {
  0: 'Completely wrong',
  1: 'Mostly wrong',
  2: 'Somewhat right',
  3: 'Mostly right',
  4: 'Completely right',
};

export const MAX_SCORE = 4;

export const DEFAULT_BATCH_SIZE = 10;

/**
 * Grades for one response, keyed by who gave them. Only the student grades
 * today; an auto-grader can add its own entry (e.g. `ai: { score, remark }`)
 * and `finalScore` decides which one counts.
 */
export interface ExamGrades {
  self?: ExamScore;
}

export interface ExamResponse {
  cardId: string;
  /** Empty when skipped. */
  answer: string;
  /** "I don't know": scored as completely wrong and never graded. */
  skipped: boolean;
  grades: ExamGrades;
}

/**
 * - `answering`: writing answers for the current batch.
 * - `grading`: grading the batch's answers (skipped cards are left out).
 * - `review`: the batch overview, with retry / continue / finish.
 * - `finished`: the overview of the whole exam.
 */
export type ExamPhase = 'answering' | 'grading' | 'review' | 'finished';

export interface ExamState {
  /** Every card, arranged once when the exam starts. */
  pool: Card[];
  /** Shuffled or in the cards' own order; retries follow it too. */
  cardOrder: StudyOrder;
  batchSize: number;
  /** The current batch is `pool.slice(batchStart, batchStart + batchSize)`. */
  batchStart: number;
  /** The current batch in play order (reshuffled on retry unless sequential). */
  order: Card[];
  phase: ExamPhase;
  /** Position in `order` while answering, or in `gradingQueue` while grading. */
  index: number;
  /** Responses for every batch so far, keyed by card id. */
  responses: Record<string, ExamResponse>;
}

export type ExamAction =
  | { type: 'answer'; text: string }
  | { type: 'skip' }
  | { type: 'back' }
  | { type: 'grade'; score: ExamScore }
  | { type: 'backGrade' }
  | { type: 'retry'; random?: RandomSource }
  | { type: 'continue' }
  /** Ends the exam, from any phase. Cards without a final score are left out. */
  | { type: 'finish' };

export function createExam(
  cards: readonly Card[],
  batchSize: number,
  cardOrder: StudyOrder = 'shuffled',
  random?: RandomSource,
): ExamState {
  const pool = arrange(cards, cardOrder, random);
  const size = Math.max(1, Math.floor(batchSize) || 1);

  return {
    pool,
    cardOrder,
    batchSize: size,
    batchStart: 0,
    order: pool.slice(0, size),
    phase: 'answering',
    index: 0,
    responses: {},
  };
}

export function currentBatch(state: ExamState): Card[] {
  return state.pool.slice(state.batchStart, state.batchStart + state.batchSize);
}

/** 1-based number of the current batch. */
export function batchNumber(state: ExamState): number {
  return Math.floor(state.batchStart / state.batchSize) + 1;
}

/** Cards not yet put in any batch. */
export function remainingCount(state: ExamState): number {
  return Math.max(0, state.pool.length - (state.batchStart + state.batchSize));
}

/** The batch's cards that need grading, in play order. */
export function gradingQueue(state: ExamState): Card[] {
  return state.order.filter((card) => !state.responses[card.id]?.skipped);
}

export function currentCard(state: ExamState): Card | undefined {
  if (state.phase === 'answering') return state.order[state.index];
  if (state.phase === 'grading') return gradingQueue(state)[state.index];
  return undefined;
}

export function examReducer(state: ExamState, action: ExamAction): ExamState {
  switch (action.type) {
    case 'answer':
    case 'skip': {
      const card = currentCard(state);
      if (state.phase !== 'answering' || !card) return state;

      const skipped = action.type === 'skip';
      const response: ExamResponse = { cardId: card.id, answer: skipped ? '' : action.text, skipped, grades: {} };
      return advanceAnswering({ ...state, responses: { ...state.responses, [card.id]: response } });
    }

    case 'back': {
      if (state.phase !== 'answering' || state.index === 0) return state;
      return { ...state, index: state.index - 1 };
    }

    case 'grade': {
      const card = currentCard(state);
      const response = card && state.responses[card.id];
      if (state.phase !== 'grading' || !card || !response) return state;

      const responses = { ...state.responses, [card.id]: { ...response, grades: { ...response.grades, self: action.score } } };
      const index = state.index + 1;
      const done = index >= gradingQueue(state).length;
      return { ...state, responses, index: done ? 0 : index, phase: done ? 'review' : 'grading' };
    }

    case 'backGrade': {
      if (state.phase !== 'grading' || state.index === 0) return state;
      return { ...state, index: state.index - 1 };
    }

    case 'retry': {
      if (state.phase !== 'review') return state;

      const batch = currentBatch(state);
      const responses = { ...state.responses };
      for (const card of batch) delete responses[card.id];
      return { ...state, responses, order: arrange(batch, state.cardOrder, action.random), index: 0, phase: 'answering' };
    }

    case 'continue': {
      if (state.phase !== 'review' || remainingCount(state) === 0) return state;

      const batchStart = state.batchStart + state.batchSize;
      return {
        ...state,
        batchStart,
        order: state.pool.slice(batchStart, batchStart + state.batchSize),
        index: 0,
        phase: 'answering',
      };
    }

    case 'finish':
      return { ...state, index: 0, phase: 'finished' };
  }
}

/** After an answer: the next card, or grading once the batch is answered. */
function advanceAnswering(state: ExamState): ExamState {
  const index = state.index + 1;
  if (index < state.order.length) return { ...state, index };

  // Every card was skipped: nothing to grade.
  const phase = gradingQueue(state).length > 0 ? 'grading' : 'review';
  return { ...state, index: 0, phase };
}

/**
 * The score that counts for a response, or `undefined` while it is ungraded.
 * A skipped card is completely wrong. Later grade sources (an auto-grader)
 * slot in here, below the student's own grade, which always wins.
 */
export function finalScore(response: ExamResponse): ExamScore | undefined {
  if (response.skipped) return 0;
  return response.grades.self;
}

export interface ExamResult {
  card: Card;
  response: ExamResponse;
  score: ExamScore;
}

/**
 * Scored results, in pool order. `batch` covers the current batch; `all`
 * covers the whole exam. Unanswered and ungraded cards are left out.
 */
export function examResults(state: ExamState, scope: 'batch' | 'all'): ExamResult[] {
  const cards = scope === 'batch' ? currentBatch(state) : state.pool;
  const results: ExamResult[] = [];

  for (const card of cards) {
    const response = state.responses[card.id];
    const score = response && finalScore(response);
    if (response && score !== undefined) results.push({ card, response, score });
  }

  return results;
}

export type ResultBucket = 'right' | 'partial' | 'wrong';

/** Mostly or completely right, somewhat right, or mostly or completely wrong. */
export function bucketFor(score: ExamScore): ResultBucket {
  if (score >= 3) return 'right';
  if (score === 2) return 'partial';
  return 'wrong';
}

export type LetterGrade = 'A' | 'B' | 'C' | 'D' | 'F';

/** Standard US scale: A 90+, B 80+, C 70+, D 60+, F below. */
export function letterGrade(percent: number): LetterGrade {
  if (percent >= 90) return 'A';
  if (percent >= 80) return 'B';
  if (percent >= 70) return 'C';
  if (percent >= 60) return 'D';
  return 'F';
}

export interface ExamTotals {
  count: number;
  points: number;
  maxPoints: number;
  percent: number;
  /** `undefined` when nothing was scored. */
  letter: LetterGrade | undefined;
  right: number;
  partial: number;
  wrong: number;
}

export function scoreResults(results: readonly ExamResult[]): ExamTotals {
  const totals = { count: results.length, points: 0, maxPoints: results.length * MAX_SCORE, right: 0, partial: 0, wrong: 0 };

  for (const { score } of results) {
    totals.points += score;
    totals[bucketFor(score)]++;
  }

  const percent = totals.maxPoints === 0 ? 0 : Math.round((totals.points / totals.maxPoints) * 100);
  return { ...totals, percent, letter: totals.count === 0 ? undefined : letterGrade(percent) };
}

/** Totals per sheet, keyed by sheet id, in the order each sheet first appears. */
export function scoreResultsBySheet(results: readonly ExamResult[]): Map<string, ExamTotals> {
  const groups = new Map<string, ExamResult[]>();
  for (const result of results) {
    const group = groups.get(result.card.sheetId) ?? [];
    group.push(result);
    groups.set(result.card.sheetId, group);
  }

  return new Map([...groups].map(([sheetId, group]) => [sheetId, scoreResults(group)]));
}

/** Whether leaving now would throw away work. */
export function hasUnsavedWork(state: ExamState): boolean {
  return state.phase !== 'finished' && Object.keys(state.responses).length > 0;
}
