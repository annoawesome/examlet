import type { StudyOrder } from '../lib/session';

const ORDER_LABELS: Record<StudyOrder, string> = {
  shuffled: 'Shuffled',
  sequential: 'In order',
};

interface OrderToggleProps {
  order: StudyOrder;
  /** Link that switches the session to the given order. */
  orderHref: (order: StudyOrder) => string;
}

/** Switches between shuffled cards and the cards' own order. */
export function OrderToggle({ order, orderHref }: OrderToggleProps) {
  return (
    <nav className="mode-toggle" aria-label="Card order">
      {(['shuffled', 'sequential'] as const).map((option) => (
        <a key={option} className={order === option ? 'is-active' : ''} aria-current={order === option} href={orderHref(option)}>
          {ORDER_LABELS[option]}
        </a>
      ))}
    </nav>
  );
}
