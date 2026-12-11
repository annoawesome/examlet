import { useRef, useState, type ChangeEvent } from 'react';

import { NewTopicForm } from '../components/NewTopicForm';
import { Notice, type NoticeMessage } from '../components/Notice';
import { SheetTile } from '../components/SheetTile';
import { TopicIcon, TopicTile } from '../components/TopicTile';
import { useAsync } from '../hooks/useAsync';
import { useRepository } from '../hooks/RepositoryContext';
import { downloadTextFile } from '../lib/download';
import { IMPORT_ACCEPT, exportTopic, importFiles, importNotice } from '../lib/importFiles';
import { NEW_SHEET_ID, navigate } from '../lib/routes';
import { FILE_EXTENSION, fileNameFor, serializeStudysheet } from '../lib/studysheetFile';
import { TOPIC_FILE_EXTENSION } from '../lib/topicFile';
import { newTopic, partitionSheets, plural, summarizeTopics } from '../lib/topics';
import type { StudysheetSummary, Topic, TopicSummary } from '../lib/types';

export function HomePage() {
  const repository = useRepository();
  const [library, reload] = useAsync(async () => {
    const [sheets, topics] = await Promise.all([repository.listSummaries(), repository.listTopics()]);
    return { sheets, topics };
  }, [repository]);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [creatingTopic, setCreatingTopic] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';

    setNotice(importNotice(await importFiles(repository, files)));
    reload();
  };

  const onCreateTopic = async (name: string, description: string) => {
    const topic = newTopic(name, description);
    await repository.saveTopic(topic);
    navigate({ name: 'topic', topicId: topic.id });
  };

  const onExportSheet = async (summary: StudysheetSummary) => {
    const data = await repository.get(summary.id);
    if (data) downloadTextFile(fileNameFor(data.sheet.title), serializeStudysheet(data));
  };

  const onExportTopic = async (topic: TopicSummary, sheets: StudysheetSummary[]) => {
    const { fileName, text } = await exportTopic(repository, topic, sheets);
    downloadTextFile(fileName, text);
  };

  const onDeleteSheet = async (summary: StudysheetSummary) => {
    if (!window.confirm(`Delete "${summary.title}" and its ${plural(summary.cardCount, 'card')}? This cannot be undone.`)) return;

    await repository.delete(summary.id);
    reload();
  };

  const onMoveSheet = async (summary: StudysheetSummary, topicId: string | null) => {
    await repository.setSheetTopic(summary.id, topicId);
    reload();
  };

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">Your library</h1>
          <p className="page-subtitle">Everything is stored in this browser. Export a sheet or topic to back it up or share it.</p>
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={() => fileInput.current?.click()}>
            Import
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => setCreatingTopic(true)} disabled={creatingTopic}>
            New topic
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'edit', sheetId: NEW_SHEET_ID })}>
            New studysheet
          </button>
          <input ref={fileInput} type="file" accept={IMPORT_ACCEPT} multiple hidden onChange={onImport} data-testid="import-input" />
        </div>
      </header>

      {notice && <Notice notice={notice} onDismiss={() => setNotice(null)} />}

      {creatingTopic && <NewTopicForm onCreate={onCreateTopic} onCancel={() => setCreatingTopic(false)} />}

      {library.status === 'loading' && <p className="muted">Loading…</p>}
      {library.status === 'error' && <p className="notice notice-error">Could not open storage: {library.error.message}</p>}

      {library.status === 'success' && (
        <Library
          sheets={library.data.sheets}
          topics={library.data.topics}
          onExportSheet={onExportSheet}
          onExportTopic={onExportTopic}
          onDeleteSheet={onDeleteSheet}
          onMoveSheet={onMoveSheet}
        />
      )}
    </div>
  );
}

interface LibraryProps {
  sheets: StudysheetSummary[];
  topics: Topic[];
  onExportSheet: (sheet: StudysheetSummary) => void;
  onExportTopic: (topic: TopicSummary, sheets: StudysheetSummary[]) => void;
  onDeleteSheet: (sheet: StudysheetSummary) => void;
  onMoveSheet: (sheet: StudysheetSummary, topicId: string | null) => void;
}

/** Topics first, then the studysheets that are not in any topic. */
function Library({ sheets, topics, onExportSheet, onExportTopic, onDeleteSheet, onMoveSheet }: LibraryProps) {
  const { unassigned, byTopic } = partitionSheets(sheets, topics);
  const topicSummaries = summarizeTopics(topics, sheets);
  const moveOptions = topics.map((topic) => ({ value: topic.id, label: `Move to ${topic.name}` }));

  if (topics.length === 0 && unassigned.length === 0) {
    return (
      <div className="empty">
        <h2>No studysheets yet</h2>
        <p className="muted">
          Create one for your next exam, or import a <code>{FILE_EXTENSION}</code> or <code>{TOPIC_FILE_EXTENSION}</code> file.
        </p>
      </div>
    );
  }

  return (
    <>
      {topics.length > 0 && (
        <section className="library-section" aria-labelledby="topics-heading">
          <h2 id="topics-heading" className="library-heading">
            <TopicIcon /> Topics <span className="library-count">{topics.length}</span>
          </h2>
          <ul className="sheet-grid topic-grid">
            {topicSummaries.map((topic) => {
              const members = byTopic.get(topic.id) ?? [];
              return (
                <TopicTile
                  key={topic.id}
                  topic={topic}
                  sheetTitles={members.map((sheet) => sheet.title)}
                  onExport={() => onExportTopic(topic, members)}
                />
              );
            })}
          </ul>
        </section>
      )}

      <section className="library-section" aria-labelledby="sheets-heading">
        <h2 id="sheets-heading" className="library-heading">
          Studysheets <span className="library-count">{unassigned.length}</span>
        </h2>
        {unassigned.length === 0 ? (
          <p className="muted library-empty">Every studysheet is inside a topic. New sheets without a topic show up here.</p>
        ) : (
          <ul className="sheet-grid">
            {unassigned.map((sheet) => (
              <SheetTile
                key={sheet.id}
                sheet={sheet}
                onExport={() => onExportSheet(sheet)}
                onDelete={() => onDeleteSheet(sheet)}
                moveOptions={moveOptions}
                onMove={(topicId) => onMoveSheet(sheet, topicId)}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
