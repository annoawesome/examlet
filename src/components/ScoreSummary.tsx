import type { CSSProperties } from 'react';

import type { SessionScore } from '../lib/session';
import type { Card } from '../lib/types';
import { MathText } from './MathText';

export interface SheetScore {
  sheetId: string;
  title: string;
  score: SessionScore;
}

interface ScoreSummaryProps {
  score: SessionScore;
  missed: Card[];
  /** Per-sheet results, shown when a session mixes several sheets. */
  breakdown?: SheetScore[];
  onRestart: () => void;
  onRetryMissed: () => void;
  onExit: () => void;
  exitLabel?: string;
}

function verdictFor(percent: number): string {
  if (percent === 100) return 'Perfect run!';
  if (percent >= 80) return 'Great work.';
  if (percent >= 50) return 'Getting there.';
  return 'Keep practicing.';
}

export function ScoreSummary({
  score,
  missed,
  breakdown,
  onRestart,
  onRetryMissed,
  onExit,
  exitLabel = 'Back to studysheet',
}: ScoreSummaryProps) {
  return (
    <section className="score" aria-labelledby="score-title">
      <div className="score-ring" style={{ '--percent': score.percent } as CSSProperties}>
        <span className="score-percent">{score.percent}%</span>
      </div>

      <h2 id="score-title" className="score-title">{verdictFor(score.percent)}</h2>
      <p className="score-detail">
        You got <strong>{score.right}</strong> of <strong>{score.total}</strong> right
        {score.wrong > 0 && <> and missed <strong>{score.wrong}</strong></>}.
      </p>

      <div className="score-actions">
        {missed.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={onRetryMissed}>
            Retry {missed.length} missed
          </button>
        )}
        <button type="button" className={`btn ${missed.length > 0 ? 'btn-secondary' : 'btn-primary'}`} onClick={onRestart}>
          Restart all
        </button>
        <button type="button" className="btn btn-ghost" onClick={onExit}>
          {exitLabel}
        </button>
      </div>

      {breakdown && breakdown.length > 0 && <ScoreBreakdown breakdown={breakdown} />}

      {missed.length > 0 && (
        <div className="missed">
          <h3 className="missed-title">Cards to review</h3>
          <ul className="missed-list">
            {missed.map((card) => (
              <li key={card.id} className="missed-item">
                <MathText text={card.term} className="missed-term" />
                <MathText text={card.definition} className="missed-definition" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** One row per sheet, weakest first, so the sheet to revisit is at the top. */
export function ScoreBreakdown({ breakdown }: { breakdown: SheetScore[] }) {
  const rows = [...breakdown].sort((a, b) => a.score.percent - b.score.percent || a.title.localeCompare(b.title));

  return (
    <div className="breakdown">
      <h3 className="breakdown-title">By studysheet</h3>
      <ul className="breakdown-list">
        {rows.map(({ sheetId, title, score }) => (
          <li key={sheetId} className="breakdown-row">
            <span className="breakdown-name">{title}</span>
            <span className="breakdown-bar" aria-hidden="true">
              <span className="breakdown-bar-fill" style={{ width: `${score.percent}%` }} />
            </span>
            <span className="breakdown-score">
              <strong>{score.percent}%</strong>
              <span className="muted">
                {' '}
                {score.right}/{score.total}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
