import { ExamSession } from '../components/ExamSession';
import { StudySession } from '../components/StudySession';
import { useAsync } from '../hooks/useAsync';
import { useRepository } from '../hooks/RepositoryContext';
import { hrefFor, navigate } from '../lib/routes';
import type { StudyDirection } from '../lib/session';

interface StudyPageProps {
  sheetId: string;
  direction: StudyDirection;
  /** `exam` runs a mock exam over the cards instead of flashcards. */
  mode?: 'study' | 'exam';
}

export function StudyPage({ sheetId, direction, mode = 'study' }: StudyPageProps) {
  const repository = useRepository();
  const [data] = useAsync(() => repository.get(sheetId), [repository, sheetId]);

  if (data.status === 'loading') return <p className="page muted">Loading…</p>;
  if (data.status === 'error') return <p className="page notice notice-error">{data.error.message}</p>;

  if (!data.data || data.data.cards.length === 0) {
    return (
      <div className="page empty">
        <h1>Nothing to study</h1>
        <p className="muted">This studysheet has no cards yet.</p>
        <a className="btn btn-primary" href={hrefFor({ name: 'edit', sheetId })}>
          Add cards
        </a>
      </div>
    );
  }

  const { sheet, cards } = data.data;

  const Session = mode === 'exam' ? ExamSession : StudySession;

  // Remount the session whenever the direction changes.
  return (
    <Session
      key={direction}
      cards={cards}
      direction={direction}
      backHref={hrefFor({ name: 'edit', sheetId: sheet.id })}
      backLabel={sheet.title}
      directionHref={(next) => hrefFor({ name: mode, sheetId: sheet.id, direction: next })}
      onExit={() => navigate({ name: 'edit', sheetId: sheet.id })}
      exitLabel="Back to studysheet"
    />
  );
}
