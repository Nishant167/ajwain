import { useEffect, useState } from 'react';
import { SubjectTag } from '../components/primitives';
import { useData } from '../context/DataContext';
import { api } from '../lib/api';
import { dueLabel } from '../lib/format';
import type { ReviewCard, ReviewPreview } from '../lib/types';

const GRADES: { rating: 1 | 2 | 3 | 4; label: string; hint: string; key: keyof ReviewPreview }[] = [
  { rating: 1, label: 'Again', hint: 'Forgot it', key: 'again' },
  { rating: 2, label: 'Hard', hint: 'Struggled', key: 'hard' },
  { rating: 3, label: 'Good', hint: 'Recalled', key: 'good' },
  { rating: 4, label: 'Easy', hint: 'Effortless', key: 'easy' },
];

function intervalText(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return '1d';
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1)}y`;
}

function ReviewRow({ card }: { card: ReviewCard }) {
  const { gradeReview } = useData();
  const [preview, setPreview] = useState<ReviewPreview | null>(null);
  const [grading, setGrading] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .previewReview(card.issueId)
      .then((r) => alive && setPreview(r.preview))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [card.issueId]);

  async function grade(rating: 1 | 2 | 3 | 4) {
    setGrading(true);
    await gradeReview(card.issueId, rating);
    // The row leaves the due list on the next queue refresh; no local cleanup needed.
  }

  return (
    <article className="panel" style={{ marginBottom: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <SubjectTag subject={card.subject} />
        <span style={{ flex: 1 }} />
        <span className="issue-key">{card.issueKey}</span>
      </div>
      <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 4 }}>{card.issueTitle}</h3>
      <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 16 }}>
        {card.reps === 0
          ? 'First review'
          : `Reviewed ${card.reps}\u00d7${card.lapses ? ` \u00b7 ${card.lapses} lapse${card.lapses > 1 ? 's' : ''}` : ''}`}
      </p>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {GRADES.map((g) => (
          <button
            key={g.rating}
            className={g.rating === 3 ? 'btn btn-primary' : 'btn btn-secondary'}
            style={{ flexDirection: 'column', gap: 2, padding: '10px 6px', height: 'auto' }}
            disabled={grading}
            onClick={() => void grade(g.rating)}
            title={g.hint}
          >
            <span style={{ fontWeight: 700 }}>{g.label}</span>
            <span style={{ fontSize: 11, opacity: 0.75 }}>
              {preview ? intervalText(preview[g.key]) : '·'}
            </span>
          </button>
        ))}
      </div>
    </article>
  );
}

export function ReviewView() {
  const { reviews, loading, settings } = useData();

  if (loading || !reviews) return <p className="center-note">Loading your reviews…</p>;

  const { due, upcoming } = reviews;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Review</p>
        <h1 className="page-title">Review</h1>
        <p className="page-sub">
          Mastered topics resurface here just before you'd forget them. Grade your recall and the next
          review is scheduled automatically.
        </p>
      </header>

      {due.length === 0 ? (
        <div className="panel empty-state">
          <h3>Nothing due today</h3>
          <p>
            You're all caught up. Master more topics on the board and they'll show up here on the day
            they're worth revisiting.
          </p>
        </div>
      ) : (
        <>
          <p className="eyebrow" style={{ marginBottom: 12 }}>
            Due now · {due.length}
          </p>
          {due.map((card) => (
            <ReviewRow key={card.issueId} card={card} />
          ))}
        </>
      )}

      {upcoming.length > 0 && (
        <>
          <p className="eyebrow" style={{ margin: '24px 0 12px' }}>
            Coming up · {upcoming.length}
          </p>
          <div className="panel" style={{ padding: 0 }}>
            {upcoming.map((card, i) => (
              <div
                key={card.issueId}
                className="issue-row"
                style={{ borderTop: i === 0 ? 'none' : undefined, cursor: 'default' }}
              >
                <SubjectTag subject={card.subject} label={false} />
                <span className="issue-key">{card.issueKey}</span>
                <span className="issue-row-title">{card.issueTitle}</span>
                <span className="chip">{dueLabel(card.dueDate)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
