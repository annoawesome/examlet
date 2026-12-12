import type { ReactNode } from 'react';

import { hrefFor } from '../lib/routes';
import { plural } from '../lib/topics';
import type { StudysheetSummary } from '../lib/types';

export interface MoveOption {
  /** Topic id, or `null` for the main list. */
  value: string | null;
  label: string;
}

interface SheetTileProps {
  sheet: StudysheetSummary;
  onExport: () => void;
  onDelete: () => void;
  /** Places this sheet can move to. The control is hidden when empty. */
  moveOptions?: MoveOption[];
  onMove?: (topicId: string | null) => void;
  /** Extra actions, placed before Export. */
  children?: ReactNode;
}

const NO_TOPIC = '__none__';

export function SheetTile({ sheet, onExport, onDelete, moveOptions = [], onMove, children }: SheetTileProps) {
  const canStudy = sheet.cardCount > 0;

  return (
    <li className="sheet-tile">
      <a className="sheet-tile-main" href={hrefFor({ name: 'edit', sheetId: sheet.id })}>
        <h2 className="sheet-tile-title">{sheet.title}</h2>
        {sheet.description && <p className="sheet-tile-description">{sheet.description}</p>}
        <p className="sheet-tile-meta">
          {plural(sheet.cardCount, 'card')} · Updated {formatDate(sheet.updatedAt)}
        </p>
      </a>

      <div className="sheet-tile-actions">
        {canStudy ? (
          <>
            <a className="btn btn-primary btn-sm" href={hrefFor({ name: 'study', sheetId: sheet.id, direction: 'term' })}>
              Study
            </a>
            <a className="btn btn-secondary btn-sm" href={hrefFor({ name: 'study', sheetId: sheet.id, direction: 'definition' })}>
              Study reversed
            </a>
            <a className="btn btn-secondary btn-sm" href={hrefFor({ name: 'exam', sheetId: sheet.id, direction: 'term' })}>
              Start Exam
            </a>
          </>
        ) : (
          <a className="btn btn-secondary btn-sm" href={hrefFor({ name: 'edit', sheetId: sheet.id })}>
            Add cards
          </a>
        )}
        <span className="spacer" />
        {children}
        {onMove && moveOptions.length > 0 && (
          <select
            className="move-select"
            aria-label={`Move ${sheet.title} to a topic`}
            value=""
            onChange={(event) => {
              const { value } = event.target;
              onMove(value === NO_TOPIC ? null : value);
            }}
          >
            <option value="" disabled hidden>
              Move…
            </option>
            {moveOptions.map((option) => (
              <option key={option.value ?? NO_TOPIC} value={option.value ?? NO_TOPIC}>
                {option.label}
              </option>
            ))}
          </select>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExport} aria-label={`Export ${sheet.title}`}>
          Export
        </button>
        <button type="button" className="btn btn-ghost btn-sm btn-danger" onClick={onDelete} aria-label={`Delete ${sheet.title}`}>
          Delete
        </button>
      </div>
    </li>
  );
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
