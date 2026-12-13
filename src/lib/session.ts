import { arrange, type RandomSource, type StudyOrder } from './shuffle';
import type { Card } from './types';

/**
 * Which side of the card is shown first.
 * - `term`: see the term, reveal the definition.
 * - `definition`: see the definition, reveal the term.
 */
export type StudyDirection = 'term' | 'definition';

export type { StudyOrder };

export type Grade = 'right' | 'wrong';

export interface StudySession {
  deck: Card[];
  index: number;
  revealed: boolean;
  grades: Record<string, Grade>;
  /** Kept so a restart plays the cards in the same kind of order. */
  cardOrder: StudyOrder;
}

export type SessionAction =
  | { type: 'flip' }
  | { type: 'grade'; grade: Grade }
  | { type: 'back' }
  | { type: 'restart'; cards: Card[]; random?: RandomSource };

export interface SessionScore {
  right: number;
  wrong: number;
  total: number;
  percent: number;
}

/** Starts a session over a copy of `cards`, shuffled unless `cardOrder` is `sequential`. */
export function createSession(cards: readonly Card[], cardOrder: StudyOrder = 'shuffled', random?: RandomSource): StudySession {
  return {
    deck: arrange(cards, cardOrder, random),
    index: 0,
    revealed: false,
    grades: {},
    cardOrder,
  };
}

export function isComplete(session: StudySession): boolean {
  return session.index >= session.deck.length;
}

export function currentCard(session: StudySession): Card | undefined {
  return session.deck[session.index];
}

export function sessionReducer(session: StudySession, action: SessionAction): StudySession {
  switch (action.type) {
    case 'flip': {
      if (isComplete(session)) return session;
      return { ...session, revealed: !session.revealed };
    }

    case 'grade': {
      // A card can only be graded once the student has seen the answer.
      const card = currentCard(session);
      if (!card || !session.revealed) return session;

      return {
        ...session,
        index: session.index + 1,
        revealed: false,
        grades: { ...session.grades, [card.id]: action.grade },
      };
    }

    case 'back': {
      if (session.index === 0) return session;

      const index = session.index - 1;
      const previous = session.deck[index];
      const grades = { ...session.grades };
      if (previous) delete grades[previous.id];

      return { ...session, index, revealed: false, grades };
    }

    case 'restart':
      return createSession(action.cards, session.cardOrder, action.random);
  }
}

export function scoreSession(session: StudySession): SessionScore {
  const total = session.deck.length;

  let right = 0;
  let wrong = 0;
  for (const grade of Object.values(session.grades)) {
    if (grade === 'right') right++;
    else wrong++;
  }

  const percent = total === 0 ? 0 : Math.round((right / total) * 100);

  return { right, wrong, total, percent };
}

/**
 * The score of each sheet that has cards in the deck, keyed by sheet id, in
 * the order each sheet first appears in the deck.
 */
export function scoreBySheet(session: StudySession): Map<string, SessionScore> {
  const tallies = new Map<string, { right: number; wrong: number; total: number }>();

  for (const card of session.deck) {
    const tally = tallies.get(card.sheetId) ?? { right: 0, wrong: 0, total: 0 };
    tally.total++;
    const grade = session.grades[card.id];
    if (grade === 'right') tally.right++;
    else if (grade === 'wrong') tally.wrong++;
    tallies.set(card.sheetId, tally);
  }

  return new Map(
    [...tallies].map(([sheetId, { right, wrong, total }]) => [
      sheetId,
      { right, wrong, total, percent: total === 0 ? 0 : Math.round((right / total) * 100) },
    ]),
  );
}

/** Cards graded wrong, in the order they were studied. */
export function missedCards(session: StudySession): Card[] {
  return session.deck.filter((card) => session.grades[card.id] === 'wrong');
}
