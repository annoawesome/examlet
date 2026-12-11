import { hrefFor } from '../lib/routes';
import { plural } from '../lib/topics';
import type { TopicSummary } from '../lib/types';

interface TopicTileProps {
  topic: TopicSummary;
  /** Titles of the topic's sheets, shown as a preview. */
  sheetTitles: string[];
  onExport: () => void;
}

const PREVIEW_COUNT = 4;

/** A topic on the home page. Styled as a stack so it reads as a collection. */
export function TopicTile({ topic, sheetTitles, onExport }: TopicTileProps) {
  const hidden = sheetTitles.length - PREVIEW_COUNT;

  return (
    <li className="topic-tile">
      <a className="topic-tile-main" href={hrefFor({ name: 'topic', topicId: topic.id })}>
        <span className="topic-eyebrow">
          <TopicIcon /> Topic
        </span>
        <h2 className="topic-tile-title">{topic.name}</h2>
        {topic.description && <p className="sheet-tile-description">{topic.description}</p>}

        {sheetTitles.length > 0 && (
          <ul className="topic-chips" aria-label="Studysheets">
            {sheetTitles.slice(0, PREVIEW_COUNT).map((title, index) => (
              <li key={index} className="topic-chip">
                {title}
              </li>
            ))}
            {hidden > 0 && <li className="topic-chip topic-chip-more">+{hidden} more</li>}
          </ul>
        )}

        <p className="sheet-tile-meta">
          {plural(topic.sheetCount, 'studysheet')} · {plural(topic.cardCount, 'card')}
        </p>
      </a>

      <div className="sheet-tile-actions">
        <a className="btn btn-primary btn-sm" href={hrefFor({ name: 'topic', topicId: topic.id })}>
          Open
        </a>
        {topic.cardCount > 0 && (
          <a className="btn btn-secondary btn-sm" href={hrefFor({ name: 'topicStudy', topicId: topic.id, direction: 'term', exclude: [] })}>
            Study all
          </a>
        )}
        <span className="spacer" />
        <button type="button" className="btn btn-ghost btn-sm" onClick={onExport} aria-label={`Export ${topic.name}`}>
          Export
        </button>
      </div>
    </li>
  );
}

export function TopicIcon() {
  return (
    <svg className="topic-icon" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 5.5 8 2.5l6 3-6 3-6-3Z" fill="currentColor" />
      <path d="m2 8.5 6 3 6-3M2 11.5l6 3 6-3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
