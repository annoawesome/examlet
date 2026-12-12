import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';

import { AutoGrowTextarea } from '../components/AutoGrowTextarea';
import { Notice, type NoticeMessage } from '../components/Notice';
import { SaveIndicator } from '../components/SaveIndicator';
import { SheetTile, type MoveOption } from '../components/SheetTile';
import { TopicIcon } from '../components/TopicTile';
import type { AsyncState } from '../hooks/useAsync';
import { useAutosave } from '../hooks/useAutosave';
import { useRepository } from '../hooks/RepositoryContext';
import { downloadTextFile } from '../lib/download';
import { IMPORT_ACCEPT, exportTopic, importFiles, importNotice } from '../lib/importFiles';
import { NEW_SHEET_ID, hrefFor, navigate } from '../lib/routes';
import { fileNameFor, serializeStudysheet } from '../lib/studysheetFile';
import { partitionSheets, plural, sheetsInTopic } from '../lib/topics';
import type { StudysheetSummary, Topic } from '../lib/types';

interface LibraryData {
  sheets: StudysheetSummary[];
  topics: Topic[];
}

type LoadState = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; topic: Topic };

export function TopicPage({ topicId }: { topicId: string }) {
  const repository = useRepository();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [library, reload] = useLibrary();
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const { status: saveStatus, schedule, flush } = useAutosave((topic: Topic) => repository.saveTopic(topic));

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    repository.getTopic(topicId).then((topic) => {
      if (!cancelled) setState(topic ? { status: 'ready', topic } : { status: 'missing' });
    });

    return () => {
      cancelled = true;
    };
  }, [repository, topicId]);

  if (state.status === 'loading' || library.status === 'loading') return <p className="page muted">Loading…</p>;
  if (state.status === 'missing') return <MissingTopic />;
  if (library.status === 'error') return <p className="page notice notice-error">Could not open storage: {library.error.message}</p>;

  const { topic } = state;
  const { sheets: allSheets, topics } = library.data;
  const sheets = sheetsInTopic(allSheets, topic.id);
  const available = partitionSheets(allSheets, topics).unassigned;

  const updateTopic = (fields: Partial<Pick<Topic, 'name' | 'description'>>) => {
    const next = { ...topic, ...fields, updatedAt: Date.now() };
    setState({ status: 'ready', topic: next });
    schedule({ ...next, name: next.name.trim() || 'Untitled topic' });
  };

  const moveOptions: MoveOption[] = [
    { value: null, label: 'Move to main list' },
    ...topics.filter((other) => other.id !== topic.id).map((other) => ({ value: other.id, label: `Move to ${other.name}` })),
  ];

  const setSheetTopic = async (sheet: StudysheetSummary, target: string | null) => {
    await repository.setSheetTopic(sheet.id, target);
    reload();
  };

  const onExportSheet = async (summary: StudysheetSummary) => {
    const data = await repository.get(summary.id);
    if (data) downloadTextFile(fileNameFor(data.sheet.title), serializeStudysheet(data));
  };

  const onExportTopic = async () => {
    await flush();
    const { fileName, text } = await exportTopic(repository, { ...topic, name: topic.name.trim() || 'Untitled topic' }, sheets);
    downloadTextFile(fileName, text);
  };

  const onDeleteSheet = async (summary: StudysheetSummary) => {
    if (!window.confirm(`Delete "${summary.title}" and its ${plural(summary.cardCount, 'card')}? This cannot be undone.`)) return;

    await repository.delete(summary.id);
    reload();
  };

  const onImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = '';

    setNotice(importNotice(await importFiles(repository, files, topic.id)));
    reload();
  };

  const onDeleteTopic = async (deleteSheets: boolean) => {
    // A pending autosave would otherwise recreate the topic after deletion.
    await flush();
    await repository.deleteTopic(topic.id, { deleteSheets });
    navigate({ name: 'home' });
  };

  return (
    <div className="page topic-page">
      <header className="page-header">
        <div className="editor-heading">
          <a className="back-link" href={hrefFor({ name: 'home' })}>
            ← Library
          </a>
          <SaveIndicator status={saveStatus} />
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={onExportTopic}>
            Export topic
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => fileInput.current?.click()}>
            Import
          </button>
          <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'edit', sheetId: NEW_SHEET_ID, topicId: topic.id })}>
            New studysheet
          </button>
          <input ref={fileInput} type="file" accept={IMPORT_ACCEPT} multiple hidden onChange={onImport} data-testid="topic-import-input" />
        </div>
      </header>

      <section className="editor-meta topic-meta">
        <span className="topic-eyebrow">
          <TopicIcon /> Topic
        </span>
        <label className="field">
          <span className="field-label">Name</span>
          <input className="input-title" value={topic.name} onChange={(e) => updateTopic({ name: e.target.value })} placeholder="e.g. Modern Algebra" />
        </label>

        <label className="field">
          <span className="field-label">Description</span>
          <AutoGrowTextarea
            value={topic.description}
            onChange={(e) => updateTopic({ description: e.target.value })}
            placeholder="Optional. What does this topic cover?"
          />
        </label>
      </section>

      {notice && <Notice notice={notice} onDismiss={() => setNotice(null)} />}

      {sheets.length > 0 && <TopicStudyPanel topicId={topic.id} sheets={sheets} />}

      <h2 className="section-title">
        Studysheets <span className="muted">({sheets.length})</span>
      </h2>

      {sheets.length === 0 ? (
        <div className="empty">
          <h3>No studysheets in this topic yet</h3>
          <p className="muted">Create a new one, import a file, or add existing studysheets below.</p>
        </div>
      ) : (
        <ul className="sheet-grid">
          {sheets.map((sheet) => (
            <SheetTile
              key={sheet.id}
              sheet={sheet}
              onExport={() => onExportSheet(sheet)}
              onDelete={() => onDeleteSheet(sheet)}
              moveOptions={moveOptions.length > 1 ? moveOptions : []}
              onMove={(target) => setSheetTopic(sheet, target)}
            >
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSheetTopic(sheet, null)} aria-label={`Remove ${sheet.title} from topic`}>
                Remove
              </button>
            </SheetTile>
          ))}
        </ul>
      )}

      {available.length > 0 && (
        <section className="add-sheets" aria-labelledby="add-sheets-heading">
          <h2 id="add-sheets-heading" className="section-title">
            Add existing studysheets
          </h2>
          <ul className="add-sheet-list">
            {available.map((sheet) => (
              <li key={sheet.id} className="add-sheet-row">
                <span className="add-sheet-title">{sheet.title}</span>
                <span className="muted add-sheet-meta">{plural(sheet.cardCount, 'card')}</span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSheetTopic(sheet, topic.id)} aria-label={`Add ${sheet.title} to topic`}>
                  + Add
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <DeleteTopic sheetCount={sheets.length} onDelete={onDeleteTopic} />
    </div>
  );
}

/**
 * All sheets and topics. Unlike `useAsync`, a reload keeps showing the current
 * data until the new data arrives, so the page (and its focus and study
 * picker) never flashes back to a loading state.
 */
function useLibrary() {
  const repository = useRepository();
  const [state, setState] = useState<AsyncState<LibraryData>>({ status: 'loading' });

  const reload = useCallback(() => {
    Promise.all([repository.listSummaries(), repository.listTopics()]).then(
      ([sheets, topics]) => setState({ status: 'success', data: { sheets, topics } }),
      (error: unknown) => setState({ status: 'error', error: error instanceof Error ? error : new Error(String(error)) }),
    );
  }, [repository]);

  useEffect(reload, [reload]);

  return [state, reload] as const;
}

/** Pick which sheets to include, then study all of their cards together. */
function TopicStudyPanel({ topicId, sheets }: { topicId: string; sheets: StudysheetSummary[] }) {
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());

  const included = sheets.filter((sheet) => !excluded.has(sheet.id));
  const cardCount = included.reduce((sum, sheet) => sum + sheet.cardCount, 0);
  // Only ids of sheets in this topic: stale ids would just clutter the URL.
  const exclude = sheets.filter((sheet) => excluded.has(sheet.id)).map((sheet) => sheet.id);

  const toggle = (sheetId: string) =>
    setExcluded((current) => {
      const next = new Set(current);
      if (next.has(sheetId)) next.delete(sheetId);
      else next.add(sheetId);
      return next;
    });

  const allIncluded = exclude.length === 0;

  return (
    <section className="study-panel" aria-labelledby="study-panel-heading">
      <div className="study-panel-header">
        <div>
          <h2 id="study-panel-heading" className="study-panel-title">
            Study this topic
          </h2>
          <p className="muted study-panel-summary">
            {plural(cardCount, 'card')} from {plural(included.length, 'studysheet')}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => setExcluded(allIncluded ? new Set(sheets.map((sheet) => sheet.id)) : new Set())}
        >
          {allIncluded ? 'Select none' : 'Select all'}
        </button>
      </div>

      <ul className="study-panel-list">
        {sheets.map((sheet) => (
          <li key={sheet.id}>
            <label className={`study-panel-option ${sheet.cardCount === 0 ? 'is-empty' : ''}`}>
              <input type="checkbox" checked={!excluded.has(sheet.id)} onChange={() => toggle(sheet.id)} />
              <span className="study-panel-name">{sheet.title}</span>
              <span className="muted">{plural(sheet.cardCount, 'card')}</span>
            </label>
          </li>
        ))}
      </ul>

      <div className="study-panel-actions">
        {cardCount === 0 ? (
          <>
            <button type="button" className="btn btn-secondary" disabled title="Pick a studysheet with cards">
              Start Exam
            </button>
            <button type="button" className="btn btn-secondary" disabled title="Pick a studysheet with cards">
              Study reversed
            </button>
            <button type="button" className="btn btn-primary" disabled title="Pick a studysheet with cards">
              Study
            </button>
          </>
        ) : (
          <>
            <a className="btn btn-secondary" href={hrefFor({ name: 'topicExam', topicId, direction: 'term', exclude })}>
              Start Exam
            </a>
            <a className="btn btn-secondary" href={hrefFor({ name: 'topicStudy', topicId, direction: 'definition', exclude })}>
              Study reversed
            </a>
            <a className="btn btn-primary" href={hrefFor({ name: 'topicStudy', topicId, direction: 'term', exclude })}>
              Study {plural(cardCount, 'card')}
            </a>
          </>
        )}
      </div>
    </section>
  );
}

function DeleteTopic({ sheetCount, onDelete }: { sheetCount: number; onDelete: (deleteSheets: boolean) => void }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <div className="danger-zone">
        <button type="button" className="btn btn-ghost btn-danger" onClick={() => setConfirming(true)}>
          Delete topic…
        </button>
      </div>
    );
  }

  return (
    <div className="danger-zone is-confirming" role="group" aria-label="Delete topic">
      <p>
        {sheetCount === 0
          ? 'Delete this topic? This cannot be undone.'
          : `What should happen to its ${plural(sheetCount, 'studysheet')}?`}
      </p>
      <div className="danger-zone-actions">
        <button type="button" className="btn btn-ghost" onClick={() => setConfirming(false)}>
          Cancel
        </button>
        {sheetCount > 0 && (
          <button type="button" className="btn btn-secondary" onClick={() => onDelete(false)}>
            Keep them in the main list
          </button>
        )}
        <button type="button" className="btn btn-delete" onClick={() => onDelete(true)}>
          {sheetCount === 0 ? 'Delete topic' : `Delete topic and ${plural(sheetCount, 'studysheet')}`}
        </button>
      </div>
    </div>
  );
}

function MissingTopic() {
  return (
    <div className="page empty">
      <h1>Topic not found</h1>
      <p className="muted">It may have been deleted, or it lives in a different browser.</p>
      <a className="btn btn-primary" href={hrefFor({ name: 'home' })}>
        Back to library
      </a>
    </div>
  );
}
