import { useEffect, useReducer } from 'react';

import {
  createSession,
  currentCard,
  isComplete,
  missedCards,
  scoreBySheet,
  scoreSession,
  sessionReducer,
  type Grade,
  type StudyDirection,
  type StudyOrder,
} from '../lib/session';
import type { Card } from '../lib/types';
import { Flashcard } from './Flashcard';
import { OrderToggle } from './OrderToggle';
import { ScoreSummary, type SheetScore } from './ScoreSummary';

interface StudySessionProps {
  cards: Card[];
  direction: StudyDirection;
  /** Shuffled, or in the order the cards are given. */
  order: StudyOrder;
  backHref: string;
  backLabel: string;
  /** Link that switches the session to the given direction. */
  directionHref: (direction: StudyDirection) => string;
  /** Link that switches the session to the given order. */
  orderHref: (order: StudyOrder) => string;
  onExit: () => void;
  exitLabel: string;
  /**
   * Titles of the sheets the cards come from. When set (topic study), each
   * card shows its sheet and the summary breaks the score down per sheet.
   */
  sheetTitles?: ReadonlyMap<string, string>;
}

/** A flashcard session over `cards`: flip, grade, and a score at the end. */
export function StudySession({ cards, direction, order, backHref, backLabel, directionHref, orderHref, onExit, exitLabel, sheetTitles }: StudySessionProps) {
  const [session, dispatch] = useReducer(sessionReducer, cards, (initial) => createSession(initial, order));

  const card = currentCard(session);
  const done = isComplete(session);
  const total = session.deck.length;
  const score = scoreSession(session);

  const labels = direction === 'term' ? (['Term', 'Definition'] as const) : (['Definition', 'Term'] as const);

  useStudyKeyboard({
    enabled: !done,
    revealed: session.revealed,
    onFlip: () => dispatch({ type: 'flip' }),
    onGrade: (grade) => dispatch({ type: 'grade', grade }),
  });

  const breakdown: SheetScore[] | undefined =
    sheetTitles &&
    [...scoreBySheet(session)].map(([sheetId, sheetScore]) => ({
      sheetId,
      title: sheetTitles.get(sheetId) ?? 'Studysheet',
      score: sheetScore,
    }));

  return (
    <div className="page study">
      <header className="study-header">
        <a className="back-link" href={backHref}>
          ← {backLabel}
        </a>

        <div className="study-toggles">
          <OrderToggle order={order} orderHref={orderHref} />
          <nav className="mode-toggle" aria-label="Study direction">
            <a className={direction === 'term' ? 'is-active' : ''} aria-current={direction === 'term'} href={directionHref('term')}>
              Term first
            </a>
            <a className={direction === 'definition' ? 'is-active' : ''} aria-current={direction === 'definition'} href={directionHref('definition')}>
              Definition first
            </a>
          </nav>
        </div>
      </header>

      <div
        className="progress"
        role="progressbar"
        aria-label="Cards completed"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={session.index}
      >
        <div className="progress-bar" style={{ width: `${(session.index / total) * 100}%` }} />
      </div>

      {done || !card ? (
        <ScoreSummary
          score={score}
          missed={missedCards(session)}
          breakdown={breakdown}
          onRestart={() => dispatch({ type: 'restart', cards })}
          onRetryMissed={() => dispatch({ type: 'restart', cards: missedCards(session) })}
          onExit={onExit}
          exitLabel={exitLabel}
        />
      ) : (
        <>
          <p className="study-counter">
            Card {session.index + 1} of {total}
            {sheetTitles && (
              <>
                {' · '}
                <span className="study-sheet-label">{sheetTitles.get(card.sheetId)}</span>
              </>
            )}
          </p>

          <Flashcard
            key={card.id}
            front={direction === 'term' ? card.term : card.definition}
            back={direction === 'term' ? card.definition : card.term}
            frontLabel={labels[0]}
            backLabel={labels[1]}
            revealed={session.revealed}
            onFlip={() => dispatch({ type: 'flip' })}
          />

          <div className="study-controls">
            <button type="button" className="btn btn-ghost" onClick={() => dispatch({ type: 'back' })} disabled={session.index === 0}>
              ← Back
            </button>

            {session.revealed ? (
              <div className="grade-buttons">
                <button type="button" className="btn btn-wrong" onClick={() => dispatch({ type: 'grade', grade: 'wrong' })}>
                  ✗ Missed it <kbd>1</kbd>
                </button>
                <button type="button" className="btn btn-right" onClick={() => dispatch({ type: 'grade', grade: 'right' })}>
                  ✓ Got it <kbd>2</kbd>
                </button>
              </div>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => dispatch({ type: 'flip' })}>
                Reveal {labels[1].toLowerCase()} <kbd>Space</kbd>
              </button>
            )}

            <span className="study-tally" aria-label="Running score">
              <span className="tally-right">✓ {score.right}</span>
              <span className="tally-wrong">✗ {score.wrong}</span>
            </span>
          </div>
        </>
      )}
    </div>
  );
}

interface StudyKeyboardOptions {
  enabled: boolean;
  revealed: boolean;
  onFlip: () => void;
  onGrade: (grade: Grade) => void;
}

/** Space flips; once revealed, 1 = missed and 2 = got it. */
function useStudyKeyboard({ enabled, revealed, onFlip, onGrade }: StudyKeyboardOptions) {
  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      // Let focused buttons and links handle their own activation keys.
      const onControl = event.target instanceof Element && event.target.closest('button, a, input, textarea');

      if (event.key === ' ' && !onControl) {
        event.preventDefault();
        onFlip();
      } else if (revealed && event.key === '1') {
        onGrade('wrong');
      } else if (revealed && event.key === '2') {
        onGrade('right');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, revealed, onFlip, onGrade]);
}
