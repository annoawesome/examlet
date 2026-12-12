import { useEffect, useRef, useState } from 'react';

import { CardEditorRow } from '../components/CardEditorRow';
import { AutoGrowTextarea } from '../components/AutoGrowTextarea';
import { SaveIndicator } from '../components/SaveIndicator';
import { useAsync } from '../hooks/useAsync';
import { useAutosave } from '../hooks/useAutosave';
import { useRepository } from '../hooks/RepositoryContext';
import { downloadTextFile } from '../lib/download';
import { draftFrom, emptyCard, hasContent, isBlank, moveItem, newDraft, toStored, type EditorDraft } from '../lib/editor';
import { withTopic } from '../lib/repository';
import { NEW_SHEET_ID, hrefFor, navigate, parseRoute } from '../lib/routes';
import { fileNameFor, serializeStudysheet } from '../lib/studysheetFile';
import type { CardDraft } from '../lib/types';

type LoadState = { status: 'loading' } | { status: 'missing' } | { status: 'ready'; draft: EditorDraft };

export function SheetEditorPage({ sheetId, topicId }: { sheetId: string; topicId?: string }) {
  const repository = useRepository();
  const [topics] = useAsync(() => repository.listTopics(), [repository]);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const loadedId = useRef<string | null>(null);

  const { status: saveStatus, schedule } = useAutosave(async (draft: EditorDraft) => {
    const { sheet, cards } = toStored(draft);
    await repository.save(sheet, cards);

    // The first save of a new sheet gives it a real URL, unless the user
    // already navigated away (the save was flushed on unmount).
    const current = parseRoute(window.location.hash);
    const stillOnNewSheet = current.name === 'edit' && current.sheetId === NEW_SHEET_ID;
    if (sheetId === NEW_SHEET_ID && stillOnNewSheet) {
      loadedId.current = sheet.id;
      navigate({ name: 'edit', sheetId: sheet.id }, { replace: true });
    }
  });

  useEffect(() => {
    // Swapping /new for the real id after the first save must not reload.
    if (sheetId === loadedId.current) return;

    if (sheetId === NEW_SHEET_ID) {
      setState({ status: 'ready', draft: newDraft(Date.now(), topicId) });
      return;
    }

    let cancelled = false;
    setState({ status: 'loading' });

    repository.get(sheetId).then((data) => {
      if (cancelled) return;
      loadedId.current = sheetId;
      setState(data ? { status: 'ready', draft: draftFrom(data) } : { status: 'missing' });
    });

    return () => {
      cancelled = true;
    };
  }, [repository, sheetId, topicId]);

  if (state.status === 'loading') return <p className="page muted">Loading…</p>;
  if (state.status === 'missing') return <MissingSheet />;

  const { draft } = state;
  const studyableCount = draft.cards.filter((card) => !isBlank(card)).length;

  const update = (next: EditorDraft) => {
    setState({ status: 'ready', draft: next });
    if (hasContent(next)) schedule(next);
  };

  const updateSheet = (fields: Partial<Pick<EditorDraft['sheet'], 'title' | 'description'>>) =>
    update({ ...draft, sheet: { ...draft.sheet, ...fields } });

  const topicList = topics.status === 'success' ? topics.data : [];
  const topic = topicList.find((candidate) => candidate.id === draft.sheet.topicId);
  const setTopic = (next: string | null) => update({ ...draft, sheet: withTopic(draft.sheet, next) });

  const updateCards = (cards: CardDraft[]) => update({ ...draft, cards });

  const addCard = () => {
    updateCards([...draft.cards, emptyCard()]);

    // Focus the new card's term once it renders.
    requestAnimationFrame(() => {
      const rows = document.querySelectorAll<HTMLTextAreaElement>('.card-row textarea');
      rows[rows.length - 2]?.focus();
    });
  };

  const onExport = () => {
    const stored = toStored(draft);
    downloadTextFile(fileNameFor(stored.sheet.title), serializeStudysheet(stored));
  };

  const isSaved = sheetId !== NEW_SHEET_ID;

  return (
    <div className="page editor">
      <header className="page-header">
        <div className="editor-heading">
          {topic ? (
            <a className="back-link" href={hrefFor({ name: 'topic', topicId: topic.id })}>
              ← {topic.name}
            </a>
          ) : (
            <a className="back-link" href={hrefFor({ name: 'home' })}>
              ← Library
            </a>
          )}
          <SaveIndicator status={saveStatus} />
        </div>

        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={onExport} disabled={!hasContent(draft)}>
            Export
          </button>
          <StudyLink sheetId={draft.sheet.id} mode="exam" direction="term" label="Start Exam" disabled={!isSaved || studyableCount === 0} secondary />
          <StudyLink sheetId={draft.sheet.id} direction="definition" label="Study reversed" disabled={!isSaved || studyableCount === 0} secondary />
          <StudyLink sheetId={draft.sheet.id} direction="term" label="Study" disabled={!isSaved || studyableCount === 0} />
        </div>
      </header>

      <section className="editor-meta">
        <label className="field">
          <span className="field-label">Title</span>
          <input
            className="input-title"
            value={draft.sheet.title}
            onChange={(e) => updateSheet({ title: e.target.value })}
            placeholder="e.g. Modern Algebra Exam 2"
            autoFocus={sheetId === NEW_SHEET_ID}
          />
        </label>

        <label className="field">
          <span className="field-label">Description</span>
          <AutoGrowTextarea
            value={draft.sheet.description}
            onChange={(e) => updateSheet({ description: e.target.value })}
            placeholder="Optional. What does this sheet cover?"
          />
        </label>

        {topicList.length > 0 && (
          <label className="field">
            <span className="field-label">Topic</span>
            <select className="input-select" value={topic?.id ?? ''} onChange={(e) => setTopic(e.target.value || null)}>
              <option value="">None (show in the main list)</option>
              {topicList.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <details className="math-help hint">
          <summary>Writing math</summary>
          <p>
            Press <strong>Σ</strong> beside a field to pick symbols, or type LaTeX yourself: <code>$x^2$</code> inline,{' '}
            <code>$$\int_0^1 f(x)\,dx$$</code> on its own line. A preview appears under any field with math. Use <code>\$</code> for a literal
            dollar sign; prices like $5 are left alone.
          </p>
        </details>
      </section>

      <h2 className="section-title">
        Cards <span className="muted">({studyableCount})</span>
      </h2>

      <ol className="card-list">
        {draft.cards.map((card, index) => (
          <CardEditorRow
            key={card.id}
            card={card}
            number={index + 1}
            isFirst={index === 0}
            isLast={index === draft.cards.length - 1}
            onChange={(next) => updateCards(draft.cards.map((c) => (c.id === next.id ? next : c)))}
            onRemove={() => updateCards(draft.cards.filter((c) => c.id !== card.id))}
            onMove={(offset) => updateCards(moveItem(draft.cards, index, offset))}
          />
        ))}
      </ol>

      <button type="button" className="btn btn-add-card" onClick={addCard}>
        + Add card
      </button>
    </div>
  );
}

function StudyLink(props: {
  sheetId: string;
  mode?: 'study' | 'exam';
  direction: 'term' | 'definition';
  label: string;
  disabled: boolean;
  secondary?: boolean;
}) {
  const className = `btn ${props.secondary ? 'btn-secondary' : 'btn-primary'}`;

  if (props.disabled) {
    return (
      <button type="button" className={className} disabled title="Add a card to start studying">
        {props.label}
      </button>
    );
  }

  return (
    <a className={className} href={hrefFor({ name: props.mode ?? 'study', sheetId: props.sheetId, direction: props.direction })}>
      {props.label}
    </a>
  );
}

function MissingSheet() {
  return (
    <div className="page empty">
      <h1>Studysheet not found</h1>
      <p className="muted">It may have been deleted, or it lives in a different browser.</p>
      <a className="btn btn-primary" href={hrefFor({ name: 'home' })}>
        Back to library
      </a>
    </div>
  );
}
