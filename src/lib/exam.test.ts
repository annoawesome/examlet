import { describe, expect, it } from 'vitest';

import { makeCards, seededRandom } from '../test/fixtures';
import {
  batchNumber,
  bucketFor,
  createExam,
  currentBatch,
  currentCard,
  examReducer,
  examResults,
  gradingQueue,
  hasUnsavedWork,
  letterGrade,
  remainingCount,
  scoreResults,
  scoreResultsBySheet,
  type ExamAction,
  type ExamState,
} from './exam';

function run(state: ExamState, actions: ExamAction[]): ExamState {
  return actions.reduce(examReducer, state);
}

const answer = (text = 'my answer'): ExamAction => ({ type: 'answer', text });
const skip: ExamAction = { type: 'skip' };
const grade = (score: 0 | 1 | 2 | 3 | 4): ExamAction => ({ type: 'grade', score });

describe('createExam', () => {
  it('shuffles the pool once and starts on the first batch', () => {
    const exam = createExam(makeCards(25), 10, 'shuffled', seededRandom(1));

    expect(exam.pool).toHaveLength(25);
    expect(exam.order).toEqual(exam.pool.slice(0, 10));
    expect(exam.phase).toBe('answering');
    expect(batchNumber(exam)).toBe(1);
    expect(remainingCount(exam)).toBe(15);
  });

  it('keeps the cards in their order when sequential', () => {
    const cards = makeCards(25);
    const exam = createExam(cards, 10, 'sequential', seededRandom(1));

    expect(exam.pool.map((c) => c.id)).toEqual(cards.map((c) => c.id));
    expect(exam.order.map((c) => c.id)).toEqual(cards.slice(0, 10).map((c) => c.id));
  });

  it('keeps the batch order on retry when sequential', () => {
    const cards = makeCards(6);
    let exam = createExam(cards, 3, 'sequential');
    exam = run(exam, [skip, skip, skip]);
    expect(exam.phase).toBe('review');

    exam = examReducer(exam, { type: 'retry', random: seededRandom(9) });
    expect(exam.order.map((c) => c.id)).toEqual(['card-1', 'card-2', 'card-3']);
  });

  it('keeps the batch size at least 1', () => {
    expect(createExam(makeCards(3), 0).batchSize).toBe(1);
  });
});

describe('answering', () => {
  it('records answers and moves to grading after the last card', () => {
    let exam = createExam(makeCards(2), 10);
    const [first] = exam.order;

    exam = examReducer(exam, answer('one'));
    expect(exam.responses[first!.id]).toEqual({ cardId: first!.id, answer: 'one', skipped: false, grades: {} });
    expect(exam.phase).toBe('answering');

    exam = examReducer(exam, answer('two'));
    expect(exam.phase).toBe('grading');
    expect(exam.index).toBe(0);
  });

  it('goes back to the previous card and overwrites its answer', () => {
    let exam = createExam(makeCards(3), 10);
    const first = exam.order[0]!;

    exam = run(exam, [answer('first try'), { type: 'back' }]);
    expect(currentCard(exam)).toBe(first);
    expect(exam.responses[first.id]?.answer).toBe('first try');

    exam = examReducer(exam, answer('second try'));
    expect(exam.responses[first.id]?.answer).toBe('second try');
    expect(examReducer(createExam(makeCards(2), 10), { type: 'back' }).index).toBe(0);
  });

  it('scores a skipped card 0 and leaves it out of grading', () => {
    let exam = createExam(makeCards(3), 10);
    const skippedCard = exam.order[1]!;

    exam = run(exam, [answer(), skip, answer()]);
    expect(gradingQueue(exam).map((c) => c.id)).not.toContain(skippedCard.id);
    expect(gradingQueue(exam)).toHaveLength(2);

    exam = run(exam, [grade(4), grade(4)]);
    expect(exam.phase).toBe('review');
    const totals = scoreResults(examResults(exam, 'batch'));
    expect(totals).toMatchObject({ count: 3, points: 8, maxPoints: 12, percent: 67, letter: 'D', right: 2, wrong: 1 });
  });

  it('skips grading when every card was skipped', () => {
    const exam = run(createExam(makeCards(2), 10), [skip, skip]);

    expect(exam.phase).toBe('review');
    expect(scoreResults(examResults(exam, 'batch'))).toMatchObject({ points: 0, letter: 'F' });
  });
});

describe('grading', () => {
  it('grades the queue in order and can go back to change a grade', () => {
    let exam = run(createExam(makeCards(2), 10), [answer(), answer()]);
    const [first, second] = gradingQueue(exam);

    exam = run(exam, [grade(1), { type: 'backGrade' }]);
    expect(currentCard(exam)).toBe(first);
    expect(exam.responses[first!.id]?.grades.self).toBe(1);

    exam = run(exam, [grade(3), grade(2)]);
    expect(exam.responses[first!.id]?.grades.self).toBe(3);
    expect(exam.responses[second!.id]?.grades.self).toBe(2);
    expect(exam.phase).toBe('review');
  });

  it('ignores grades outside the grading phase', () => {
    const exam = createExam(makeCards(2), 10);
    expect(examReducer(exam, grade(4))).toBe(exam);
  });
});

describe('batches', () => {
  function completeBatch(state: ExamState, score: 0 | 1 | 2 | 3 | 4 = 4): ExamState {
    let exam = state;
    for (let i = 0; i < state.order.length; i++) exam = examReducer(exam, answer());
    while (exam.phase === 'grading') exam = examReducer(exam, grade(score));
    return exam;
  }

  it('never repeats a card across continues and finishes when the pool runs out', () => {
    let exam = createExam(makeCards(7), 3, 'shuffled', seededRandom(3));
    const seen: string[] = [];

    for (;;) {
      seen.push(...exam.order.map((card) => card.id));
      exam = completeBatch(exam);
      if (remainingCount(exam) === 0) break;
      exam = examReducer(exam, { type: 'continue' });
    }

    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
    expect(currentBatch(exam)).toHaveLength(1);
    expect(examReducer(exam, { type: 'continue' })).toBe(exam);

    exam = examReducer(exam, { type: 'finish' });
    expect(exam.phase).toBe('finished');
    expect(scoreResults(examResults(exam, 'all'))).toMatchObject({ count: 7, points: 28, percent: 100, letter: 'A' });
  });

  it('retry replaces the batch answers and scores in the overall results', () => {
    let exam = createExam(makeCards(4), 2, 'shuffled', seededRandom(5));
    exam = completeBatch(exam, 4);
    exam = examReducer(exam, { type: 'continue' });
    exam = completeBatch(exam, 0);
    const batch = currentBatch(exam).map((card) => card.id);

    exam = examReducer(exam, { type: 'retry', random: seededRandom(9) });
    expect(exam.phase).toBe('answering');
    expect([...exam.order.map((c) => c.id)].sort()).toEqual([...batch].sort());
    for (const id of batch) expect(exam.responses[id]).toBeUndefined();

    exam = completeBatch(exam, 2);
    exam = examReducer(exam, { type: 'finish' });
    expect(scoreResults(examResults(exam, 'all'))).toMatchObject({ count: 4, points: 12, percent: 75, letter: 'C' });
  });
});

describe('quitting', () => {
  it('mid-answering keeps only skipped cards, which are scored', () => {
    let exam = createExam(makeCards(5), 5);
    exam = run(exam, [answer(), skip, { type: 'finish' }]);

    expect(exam.phase).toBe('finished');
    const results = examResults(exam, 'all');
    expect(results).toHaveLength(1);
    expect(results[0]?.response.skipped).toBe(true);
  });

  it('mid-grading leaves out answers that were not graded yet', () => {
    let exam = createExam(makeCards(3), 3);
    exam = run(exam, [answer(), answer(), answer(), grade(3), { type: 'finish' }]);

    expect(scoreResults(examResults(exam, 'all'))).toMatchObject({ count: 1, points: 3, maxPoints: 4, percent: 75 });
  });

  it('reports no letter when nothing was scored', () => {
    const exam = examReducer(createExam(makeCards(3), 3), { type: 'finish' });
    expect(scoreResults(examResults(exam, 'all'))).toMatchObject({ count: 0, percent: 0, letter: undefined });
  });
});

describe('scoring helpers', () => {
  it.each([
    [100, 'A'],
    [90, 'A'],
    [89, 'B'],
    [80, 'B'],
    [79, 'C'],
    [70, 'C'],
    [69, 'D'],
    [60, 'D'],
    [59, 'F'],
    [0, 'F'],
  ])('%i%% is %s', (percent, letter) => {
    expect(letterGrade(percent)).toBe(letter);
  });

  it('buckets scores', () => {
    expect([0, 1, 2, 3, 4].map((s) => bucketFor(s as 0 | 1 | 2 | 3 | 4))).toEqual(['wrong', 'wrong', 'partial', 'right', 'right']);
  });

  it('totals per sheet', () => {
    const cards = [...makeCards(2, 'a'), ...makeCards(1, 'b')].map((card, i) => ({ ...card, id: `c${i}` }));
    let exam = createExam(cards, 3);
    exam = run(exam, [answer(), answer(), answer()]);
    while (exam.phase === 'grading') {
      exam = examReducer(exam, grade(currentCard(exam)!.sheetId === 'a' ? 4 : 0));
    }

    const bySheet = scoreResultsBySheet(examResults(exam, 'all'));
    expect(bySheet.get('a')).toMatchObject({ points: 8, maxPoints: 8, percent: 100 });
    expect(bySheet.get('b')).toMatchObject({ points: 0, maxPoints: 4, percent: 0 });
  });

  it('flags unsaved work until the exam is finished', () => {
    const exam = createExam(makeCards(2), 2);
    expect(hasUnsavedWork(exam)).toBe(false);
    const answered = examReducer(exam, answer());
    expect(hasUnsavedWork(answered)).toBe(true);
    expect(hasUnsavedWork(examReducer(answered, { type: 'finish' }))).toBe(false);
  });
});
