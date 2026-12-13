/** Returns a value in [0, 1). Injectable so tests can be deterministic. */
export type RandomSource = () => number;

/** Fisher–Yates shuffle. Returns a new array and leaves the input untouched. */
export function shuffle<T>(items: readonly T[], random: RandomSource = Math.random): T[] {
  const result = [...items];

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }

  return result;
}

/**
 * The order cards are played in.
 * - `shuffled`: a fresh random order each time.
 * - `sequential`: the order the cards were given in (the author's order).
 */
export type StudyOrder = 'shuffled' | 'sequential';

/** A new array of `items` in the given order. Leaves the input untouched. */
export function arrange<T>(items: readonly T[], order: StudyOrder, random?: RandomSource): T[] {
  return order === 'sequential' ? [...items] : shuffle(items, random);
}
