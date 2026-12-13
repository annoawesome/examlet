import { useEffect, useId, useReducer, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';

import {
  DEFAULT_BATCH_SIZE,
  EXAM_SCORES,
  SCORE_LABELS,
  batchNumber,
  createExam,
  currentCard,
  examReducer,
  gradingQueue,
  hasUnsavedWork,
  type ExamScore,
} from '../lib/exam';
import type { StudyDirection, StudyOrder } from '../lib/session';
import type { Card } from '../lib/types';
import { AutoGrowTextarea } from './AutoGrowTextarea';
import { ExamOverview } from './ExamOverview';
import { sizeClassFor } from './Flashcard';
import { MathText } from './MathText';
import { OrderToggle } from './OrderToggle';

interface ExamSessionProps {
  cards: Card[];
  direction: StudyDirection;
  /** Shuffled, or in the order the cards are given. */
  order: StudyOrder;
  backHref: string;
  backLabel: string;
  /** Link that switches the exam to the given direction. */
  directionHref: (direction: StudyDirection) => string;
  /** Link that switches the exam to the given order. */
  orderHref: (order: StudyOrder) => string;
  onExit: () => void;
  exitLabel: string;
  /** Titles of the sheets the cards come from (topic exams). */
  sheetTitles?: ReadonlyMap<string, string>;
}

/** A mock exam over `cards`: pick a batch size, answer, self-grade, review. */
export function ExamSession(props: ExamSessionProps) {
  const [batchSize, setBatchSize] = useState<number | null>(null);
  const [run, setRun] = useState(0);

  if (batchSize === null) {
    return (
      <ExamSetup
        {...props}
        onStart={(size) => {
          setBatchSize(size);
          setRun((n) => n + 1);
        }}
      />
    );
  }

  return <ExamRun key={run} {...props} batchSize={batchSize} onNewExam={() => setBatchSize(null)} />;
}

const SIDE_LABELS: Record<StudyDirection, readonly [question: string, answer: string]> = {
  term: ['Term', 'Definition'],
  definition: ['Definition', 'Term'],
};

function questionOf(card: Card, direction: StudyDirection): string {
  return direction === 'term' ? card.term : card.definition;
}

function answerOf(card: Card, direction: StudyDirection): string {
  return direction === 'term' ? card.definition : card.term;
}

function ExamSetup({ cards, direction, order, backHref, backLabel, directionHref, orderHref, onStart }: ExamSessionProps & { onStart: (batchSize: number) => void }) {
  const total = cards.length;
  const [value, setValue] = useState(String(Math.min(DEFAULT_BATCH_SIZE, total)));
  const inputId = useId();

  const parsed = Number.parseInt(value, 10);
  const valid = Number.isFinite(parsed) && parsed >= 1;
  const batchSize = valid ? Math.min(parsed, total) : 0;
  const batches = valid ? Math.ceil(total / batchSize) : 0;
  const [question, answer] = SIDE_LABELS[direction];

  return (
    <div className="page study exam">
      <header className="study-header">
        <a className="back-link" href={backHref}>
          ← {backLabel}
        </a>
      </header>

      <form
        className="exam-setup"
        aria-labelledby="exam-setup-title"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid) onStart(batchSize);
        }}
      >
        <h1 id="exam-setup-title" className="exam-setup-title">
          Mock exam
        </h1>
        <p className="muted">
          Write an answer for each question without seeing the card. When the batch is done, compare your answers with the cards and grade
          yourself. {total === 1 ? 'There is 1 card.' : `There are ${total} cards.`}
        </p>

        <div className="exam-setup-row">
          <label className="field-label" htmlFor={inputId}>
            Questions per batch
          </label>
          <input
            id={inputId}
            className="exam-batch-input"
            type="number"
            inputMode="numeric"
            min={1}
            max={total}
            value={value}
            onChange={(event) => setValue(event.target.value)}
          />
          <span className="muted exam-batch-hint">{valid ? (batches === 1 ? '1 batch' : `${batches} batches`) : 'Enter a number'}</span>
        </div>

        <div className="exam-setup-row">
          <span className="field-label">Question side</span>
          <nav className="mode-toggle" aria-label="Exam direction">
            <a className={direction === 'term' ? 'is-active' : ''} aria-current={direction === 'term'} href={directionHref('term')}>
              Term
            </a>
            <a className={direction === 'definition' ? 'is-active' : ''} aria-current={direction === 'definition'} href={directionHref('definition')}>
              Definition
            </a>
          </nav>
          <span className="muted exam-batch-hint">
            You see the {question.toLowerCase()}, you write the {answer.toLowerCase()}.
          </span>
        </div>

        <div className="exam-setup-row">
          <span className="field-label">Question order</span>
          <OrderToggle order={order} orderHref={orderHref} />
          <span className="muted exam-batch-hint">
            {order === 'sequential' ? 'Questions follow the order of the cards.' : 'Questions come in a random order.'}
          </span>
        </div>

        <div className="exam-setup-actions">
          <button type="submit" className="btn btn-primary" disabled={!valid}>
            Start exam
          </button>
        </div>
      </form>
    </div>
  );
}

function ExamRun({
  cards,
  direction,
  order,
  backHref,
  backLabel,
  onExit,
  exitLabel,
  sheetTitles,
  batchSize,
  onNewExam,
}: ExamSessionProps & { batchSize: number; onNewExam: () => void }) {
  const [state, dispatch] = useReducer(examReducer, undefined, () => createExam(cards, batchSize, order));
  const card = currentCard(state);
  const dirty = hasUnsavedWork(state);
  const [questionLabel, answerLabel] = SIDE_LABELS[direction];

  // The exam lives in memory only: warn before a reload or close throws it away.
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const inProgress = state.phase === 'answering' || state.phase === 'grading';
  const queue = gradingQueue(state);
  const stepCount = state.phase === 'grading' ? queue.length : state.order.length;

  return (
    <div className="page study exam">
      <header className="study-header">
        <a
          className="back-link"
          href={backHref}
          onClick={(event) => {
            if (dirty && !window.confirm('Leave the exam? Your answers will be lost.')) event.preventDefault();
          }}
        >
          ← {backLabel}
        </a>

        {inProgress && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => dispatch({ type: 'finish' })}>
            Quit exam
          </button>
        )}
      </header>

      {inProgress && (
        <div
          className="progress"
          role="progressbar"
          aria-label={state.phase === 'grading' ? 'Answers graded' : 'Questions answered'}
          aria-valuemin={0}
          aria-valuemax={stepCount}
          aria-valuenow={state.index}
        >
          <div className="progress-bar" style={{ width: `${(state.index / stepCount) * 100}%` }} />
        </div>
      )}

      {state.phase === 'answering' && card && (
        <>
          <p className="study-counter">
            Question {state.index + 1} of {stepCount} · Batch {batchNumber(state)}
            <SheetLabel card={card} sheetTitles={sheetTitles} />
          </p>
          <ExamQuestion
            key={card.id}
            question={questionOf(card, direction)}
            questionLabel={questionLabel}
            answerLabel={answerLabel}
            initialAnswer={state.responses[card.id]?.skipped ? '' : (state.responses[card.id]?.answer ?? '')}
            canGoBack={state.index > 0}
            onAnswer={(text) => dispatch({ type: 'answer', text })}
            onSkip={() => dispatch({ type: 'skip' })}
            onBack={() => dispatch({ type: 'back' })}
          />
        </>
      )}

      {state.phase === 'grading' && card && (
        <>
          <p className="study-counter">
            Grading {state.index + 1} of {stepCount} · Batch {batchNumber(state)}
            <SheetLabel card={card} sheetTitles={sheetTitles} />
          </p>
          <ExamGradeCard
            key={card.id}
            question={questionOf(card, direction)}
            questionLabel={questionLabel}
            answer={state.responses[card.id]?.answer ?? ''}
            correct={answerOf(card, direction)}
            answerLabel={answerLabel}
            selected={state.responses[card.id]?.grades.self}
            canGoBack={state.index > 0}
            onGrade={(score) => dispatch({ type: 'grade', score })}
            onBack={() => dispatch({ type: 'backGrade' })}
          />
        </>
      )}

      {(state.phase === 'review' || state.phase === 'finished') && (
        <ExamOverview
          state={state}
          direction={direction}
          sheetTitles={sheetTitles}
          onRetry={() => dispatch({ type: 'retry' })}
          onContinue={() => dispatch({ type: 'continue' })}
          onFinish={() => dispatch({ type: 'finish' })}
          onNewExam={onNewExam}
          onExit={onExit}
          exitLabel={exitLabel}
        />
      )}
    </div>
  );
}

function SheetLabel({ card, sheetTitles }: { card: Card; sheetTitles?: ReadonlyMap<string, string> }) {
  if (!sheetTitles) return null;
  return (
    <>
      {' · '}
      <span className="study-sheet-label">{sheetTitles.get(card.sheetId)}</span>
    </>
  );
}

interface ExamQuestionProps {
  question: string;
  questionLabel: string;
  answerLabel: string;
  initialAnswer: string;
  canGoBack: boolean;
  onAnswer: (text: string) => void;
  onSkip: () => void;
  onBack: () => void;
}

function ExamQuestion({ question, questionLabel, answerLabel, initialAnswer, canGoBack, onAnswer, onSkip, onBack }: ExamQuestionProps) {
  const [text, setText] = useState(initialAnswer);
  const canSubmit = text.trim().length > 0;
  const answerId = useId();

  const submit = () => {
    if (canSubmit) onAnswer(text);
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <section className="exam-card" aria-label="Question">
      <span className="flashcard-label">{questionLabel}</span>
      <MathText text={question} className={`exam-question flashcard-text ${sizeClassFor(question)}`} />

      <label className="field-label exam-answer-label" htmlFor={answerId}>
        Your answer ({answerLabel.toLowerCase()})
      </label>
      <AutoGrowTextarea
        id={answerId}
        className="exam-answer-input"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder={`Write the ${answerLabel.toLowerCase()}…`}
        autoFocus
      />

      <div className="exam-controls">
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={!canGoBack}>
          ← Back
        </button>
        <span className="spacer" />
        <button type="button" className="btn btn-secondary" onClick={onSkip}>
          I don't know
        </button>
        <button type="button" className="btn btn-primary" onClick={submit} disabled={!canSubmit}>
          Next <kbd>⌘/Ctrl ↵</kbd>
        </button>
      </div>
    </section>
  );
}

interface ExamGradeCardProps {
  question: string;
  questionLabel: string;
  answer: string;
  correct: string;
  answerLabel: string;
  selected: ExamScore | undefined;
  canGoBack: boolean;
  onGrade: (score: ExamScore) => void;
  onBack: () => void;
}

function ExamGradeCard({ question, questionLabel, answer, correct, answerLabel, selected, canGoBack, onGrade, onBack }: ExamGradeCardProps) {
  useGradeKeyboard(onGrade);

  return (
    <section className="exam-card" aria-label="Grade your answer">
      <span className="flashcard-label">{questionLabel}</span>
      <MathText text={question} className={`exam-question flashcard-text ${sizeClassFor(question)}`} />

      <div className="exam-compare">
        <div className="exam-compare-side exam-compare-given">
          <span className="field-label">Your answer</span>
          <MathText text={answer} className="exam-compare-text" />
        </div>
        <div className="exam-compare-side exam-compare-correct">
          <span className="field-label">Correct {answerLabel.toLowerCase()}</span>
          <MathText text={correct} className="exam-compare-text" />
        </div>
      </div>

      {/* An auto-grader's suggested score and remark will go here, with these buttons as the override. */}
      <div className="exam-grade" role="group" aria-label="How well did you do?">
        <span className="field-label">How well did you do?</span>
        <div className="exam-grade-buttons">
          {EXAM_SCORES.map((score) => (
            <button
              key={score}
              type="button"
              className={`btn exam-grade-btn score-${score} ${selected === score ? 'is-selected' : ''}`}
              aria-pressed={selected === score}
              onClick={() => onGrade(score)}
            >
              <kbd>{score + 1}</kbd> {SCORE_LABELS[score]}
            </button>
          ))}
        </div>
      </div>

      <div className="exam-controls">
        <button type="button" className="btn btn-ghost" onClick={onBack} disabled={!canGoBack}>
          ← Back
        </button>
      </div>
    </section>
  );
}

/** Keys 1–5 grade the answer on screen. */
function useGradeKeyboard(onGrade: (score: ExamScore) => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select')) return;

      const score = Number(event.key) - 1;
      if (Number.isInteger(score) && score >= 0 && score <= 4) {
        event.preventDefault();
        onGrade(score as ExamScore);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onGrade]);
}
