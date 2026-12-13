import { ExamSession } from '../components/ExamSession';
import { StudySession } from '../components/StudySession';
import { useAsync } from '../hooks/useAsync';
import { useRepository } from '../hooks/RepositoryContext';
import { hrefFor, navigate } from '../lib/routes';
import type { StudyDirection, StudyOrder } from '../lib/session';
import { sheetsInTopic } from '../lib/topics';

interface TopicStudyPageProps {
  topicId: string;
  direction: StudyDirection;
  /** Sheet ids left out of this session. */
  exclude: string[];
  order?: StudyOrder;
  /** `exam` runs a mock exam over the cards instead of flashcards. */
  mode?: 'study' | 'exam';
}

export function TopicStudyPage({ topicId, direction, exclude, order = 'shuffled', mode = 'study' }: TopicStudyPageProps) {
  const repository = useRepository();
  const excludeKey = exclude.join(',');

  const [data] = useAsync(async () => {
    const topic = await repository.getTopic(topicId);
    if (!topic) return undefined;

    const skipped = new Set(excludeKey.split(','));
    // Oldest sheet first, so an in-order session follows the order the sheets were written in.
    const summaries = sheetsInTopic(await repository.listSummaries(), topicId)
      .filter((sheet) => !skipped.has(sheet.id))
      .sort((a, b) => a.createdAt - b.createdAt);
    const loaded = await Promise.all(summaries.map((summary) => repository.get(summary.id)));
    const sheets = loaded.filter((sheet) => sheet !== undefined);

    return { topic, sheets };
  }, [repository, topicId, excludeKey]);

  if (data.status === 'loading') return <p className="page muted">Loading…</p>;
  if (data.status === 'error') return <p className="page notice notice-error">{data.error.message}</p>;

  if (!data.data) {
    return (
      <div className="page empty">
        <h1>Topic not found</h1>
        <p className="muted">It may have been deleted, or it lives in a different browser.</p>
        <a className="btn btn-primary" href={hrefFor({ name: 'home' })}>
          Go home
        </a>
      </div>
    );
  }

  const { topic, sheets } = data.data;
  const cards = sheets.flatMap((sheet) => sheet.cards);
  const topicHref = hrefFor({ name: 'topic', topicId });

  if (cards.length === 0) {
    return (
      <div className="page empty">
        <h1>Nothing to study</h1>
        <p className="muted">The studysheets you picked have no cards yet.</p>
        <a className="btn btn-primary" href={topicHref}>
          Back to {topic.name}
        </a>
      </div>
    );
  }

  const sheetTitles = new Map(sheets.map(({ sheet }) => [sheet.id, sheet.title]));

  const Session = mode === 'exam' ? ExamSession : StudySession;
  const routeName = mode === 'exam' ? 'topicExam' : 'topicStudy';

  return (
    <Session
      key={`${direction}:${order}:${excludeKey}`}
      cards={cards}
      direction={direction}
      order={order}
      backHref={topicHref}
      backLabel={topic.name}
      directionHref={(next) => hrefFor({ name: routeName, topicId, direction: next, exclude, order })}
      orderHref={(next) => hrefFor({ name: routeName, topicId, direction, exclude, order: next })}
      onExit={() => navigate({ name: 'topic', topicId })}
      exitLabel="Back to topic"
      sheetTitles={sheetTitles}
    />
  );
}
