import type { CSSProperties } from 'react';

import {
  SCORE_LABELS,
  batchNumber,
  bucketFor,
  examResults,
  remainingCount,
  scoreResults,
  scoreResultsBySheet,
  type ExamResult,
  type ExamState,
  type ExamTotals,
  type ResultBucket,
} from '../lib/exam';
import type { StudyDirection } from '../lib/session';
import { plural } from '../lib/topics';
import { MathText } from './MathText';
import { ScoreBreakdown, type SheetScore } from './ScoreSummary';

interface ExamOverviewProps {
  state: ExamState;
  direction: StudyDirection;
  sheetTitles?: ReadonlyMap<string, string>;
  onRetry: () => void;
  onContinue: () => void;
  onFinish: () => void;
  onNewExam: () => void;
  onExit: () => void;
  exitLabel: string;
}

const BUCKETS: { bucket: ResultBucket; title: string }[] = [
  { bucket: 'wrong', title: 'Got wrong' },
  { bucket: 'partial', title: 'Partially right' },
  { bucket: 'right', title: 'Got right' },
];

/**
 * Results for the batch just graded (`review`) or for the whole exam
 * (`finished`): final score, letter grade, and every scored question.
 */
export function ExamOverview({ state, direction, sheetTitles, onRetry, onContinue, onFinish, onNewExam, onExit, exitLabel }: ExamOverviewProps) {
  const final = state.phase === 'finished';
  const results = examResults(state, final ? 'all' : 'batch');
  const totals = scoreResults(results);
  const overall = scoreResults(examResults(state, 'all'));
  const remaining = remainingCount(state);
  const batch = batchNumber(state);

  const breakdown: SheetScore[] | undefined =
    sheetTitles &&
    [...scoreResultsBySheet(results)].map(([sheetId, sheetTotals]) => ({
      sheetId,
      title: sheetTitles.get(sheetId) ?? 'Studysheet',
      score: { right: sheetTotals.points, wrong: sheetTotals.maxPoints - sheetTotals.points, total: sheetTotals.maxPoints, percent: sheetTotals.percent },
    }));

  return (
    <section className="score exam-overview" aria-labelledby="exam-overview-title">
      <h2 id="exam-overview-title" className="score-title">
        {final ? 'Exam results' : `Batch ${batch} results`}
      </h2>

      {totals.count === 0 ? (
        <p className="score-detail">No answers were scored, so there is nothing to grade yet.</p>
      ) : (
        <FinalScore totals={totals} />
      )}

      {!final && batch > 1 && overall.count > 0 && (
        <p className="score-detail exam-overall">
          Exam so far: <strong>{overall.percent}%</strong> ({overall.letter}) over {plural(overall.count, 'question')}
        </p>
      )}

      <div className="score-actions">
        {final ? (
          <>
            <button type="button" className="btn btn-primary" onClick={onNewExam}>
              New exam
            </button>
            <button type="button" className="btn btn-ghost" onClick={onExit}>
              {exitLabel}
            </button>
          </>
        ) : (
          <>
            {remaining > 0 ? (
              <button type="button" className="btn btn-primary" onClick={onContinue}>
                Continue ({plural(remaining, 'card')} left)
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onFinish}>
                Finish exam
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onRetry}>
              Retry this batch
            </button>
            {remaining > 0 && (
              <button type="button" className="btn btn-ghost" onClick={onFinish}>
                Quit exam
              </button>
            )}
          </>
        )}
      </div>

      {breakdown && breakdown.length > 0 && <ScoreBreakdown breakdown={breakdown} />}

      {BUCKETS.map(({ bucket, title }) => {
        const items = results.filter((result) => bucketFor(result.score) === bucket);
        if (items.length === 0) return null;

        return (
          <div key={bucket} className={`exam-results exam-results-${bucket}`}>
            <h3 className="missed-title">
              {title} <span className="muted">({items.length})</span>
            </h3>
            <ul className="exam-result-list">
              {items.map((result) => (
                <ExamResultItem key={result.card.id} result={result} direction={direction} sheetTitles={sheetTitles} />
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function FinalScore({ totals }: { totals: ExamTotals }) {
  return (
    <>
      <div className="score-ring exam-ring" style={{ '--percent': totals.percent } as CSSProperties}>
        <span className="exam-ring-inner">
          <span className="exam-letter" aria-label={`Letter grade ${totals.letter}`}>
            {totals.letter}
          </span>
          <span className="exam-percent">{totals.percent}%</span>
        </span>
      </div>

      <p className="score-detail">
        Final score <strong>{totals.points}</strong> of <strong>{totals.maxPoints}</strong> points across {plural(totals.count, 'question')}
      </p>
      <p className="exam-counts">
        <span className="tally-right">{totals.right} right</span>
        <span className="exam-tally-partial">{totals.partial} partial</span>
        <span className="tally-wrong">{totals.wrong} wrong</span>
      </p>
    </>
  );
}

function ExamResultItem({ result, direction, sheetTitles }: { result: ExamResult; direction: StudyDirection; sheetTitles?: ReadonlyMap<string, string> }) {
  const { card, response, score } = result;
  const question = direction === 'term' ? card.term : card.definition;
  const correct = direction === 'term' ? card.definition : card.term;

  return (
    <li className={`exam-result is-${bucketFor(score)}`}>
      <div className="exam-result-head">
        <MathText text={question} className="exam-result-question" />
        <span className={`exam-badge score-${score}`}>
          {score + 1}/5 · {response.skipped ? 'Skipped' : SCORE_LABELS[score]}
        </span>
      </div>
      {sheetTitles && <span className="study-sheet-label exam-result-sheet">{sheetTitles.get(card.sheetId)}</span>}
      <dl className="exam-result-body">
        <div>
          <dt>Your answer</dt>
          <dd>{response.skipped ? <em className="muted">I don't know</em> : <MathText text={response.answer} />}</dd>
        </div>
        <div>
          <dt>Correct answer</dt>
          <dd>
            <MathText text={correct} />
          </dd>
        </div>
      </dl>
    </li>
  );
}
