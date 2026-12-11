import type { SaveStatus } from '../hooks/useAutosave';

const SAVE_LABELS: Record<SaveStatus, string> = {
  idle: '',
  pending: 'Unsaved changes…',
  saving: 'Saving…',
  saved: 'All changes saved',
  error: 'Could not save. Is storage full?',
};

export function SaveIndicator({ status }: { status: SaveStatus }) {
  return (
    <span className={`save-indicator save-${status}`} role="status" aria-live="polite">
      {SAVE_LABELS[status]}
    </span>
  );
}
