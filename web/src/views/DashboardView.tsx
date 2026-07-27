import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProgressRing } from '../components/primitives';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import { daysUntil, formatMinutes } from '../lib/format';
import type { Briefing, ProductivityScore } from '../lib/types';

const REASON_LABEL: Record<string, string> = {
  overdue: 'Overdue',
  'due today': 'Today',
  'high priority': 'High priority',
  'next up': 'Next up',
};

const SCORE_LABEL: Record<keyof ProductivityScore['breakdown'], string> = {
  consistency: 'Consistency',
  completion: 'On-time',
  focus: 'Focus time',
  reviews: 'Reviews',
  deadlines: 'Deadlines',
};

export function DashboardView() {
  const { issues, subjects, summary, reviews, loading, getSubject, setActiveIssueId, settings } = useData();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [score, setScore] = useState<ProductivityScore | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setInsightsLoading(true);
    Promise.all([api.briefing(), api.productivityScore()])
      .then(([b, s]) => {
        if (cancelled) return;
        setBriefing(b);
        setScore(s);
      })
      .catch((err) => {
        if (cancelled) return;
        notify(err instanceof ApiError ? err.message : "Couldn't load today's briefing.", 'error');
      })
      .finally(() => {
        if (!cancelled) setInsightsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [notify]);

  const startFocus = (issueId: string) => {
    setActiveIssueId(issueId);
    navigate('/focus');
  };

  const openTasks = useMemo(() => issues.filter((i) => i.status !== 'done'), [issues]);

  const tiles = useMemo(
    () =>
      subjects.map((group) => {
        const groupTasks = openTasks.filter((i) => i.subject === group.id);
        const dueThisWeek = groupTasks.filter((i) => {
          const d = daysUntil(i.dueDate);
          return d !== null && d <= 7;
        }).length;
        return { group, open: groupTasks.length, dueThisWeek };
      }),
    [subjects, openTasks]
  );

  if (loading) return <p className="center-note">Loading your dashboard…</p>;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Dashboard</p>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-sub">What to do today, how it's going, and your groups.</p>
      </header>

      {/* ---------- Today: the one thing this page answers first ---------- */}
      <section className="panel coach-panel">
        <div className="coach-head">
          <h3 style={{ marginBottom: 0 }}>Today</h3>
        </div>
        {insightsLoading || !briefing ? (
          <p className="empty-note">Reading today's board…</p>
        ) : (
          <>
            <p className="coach-line">{briefing.motivationalText}</p>
            <p className="coach-sub">{briefing.summaryText}</p>
            {briefing.focusRecommendation && (
              <button
                className="btn btn-primary"
                onClick={() => startFocus(briefing.focusRecommendation!.issueId)}
              >
                Start {briefing.focusRecommendation.issueKey} · {briefing.focusRecommendation.minutes}m
              </button>
            )}

            <div className="dash-divider" />

            {briefing.priorities.length === 0 ? (
              <p className="empty-note">Nothing queued for today. Pull something up from Later.</p>
            ) : (
              briefing.priorities.map((p) => {
                const group = getSubject(p.subject);
                return (
                  <div className="due-row" key={p.id}>
                    <span className="group-swatch" style={{ background: group.color }} />
                    <span className="issue-key">{p.key}</span>
                    <span className="due-row-title">{p.title}</span>
                    <span className={p.reason === 'overdue' ? 'chip overdue' : 'chip'}>
                      {REASON_LABEL[p.reason] ?? p.reason}
                    </span>
                  </div>
                );
              })
            )}
            {briefing.neglectedSubject && (
              <p className="coach-footnote">
                {getSubject(briefing.neglectedSubject.subject).name} hasn't had a focus block in{' '}
                {briefing.neglectedSubject.days} days.
              </p>
            )}
          </>
        )}
      </section>

      {/* ---------- Your progress: score + the week's numbers, together ---------- */}
      <section className="panel" style={{ marginBottom: 22 }}>
        <h3>Your progress</h3>
        {insightsLoading || !score ? (
          <p className="empty-note">Crunching the numbers…</p>
        ) : !score.hasEnoughData ? (
          <p className="empty-note">
            Not enough data yet. Log a focus block or two and your progress will show up here.
          </p>
        ) : (
          <>
            <div className="score-top">
              <ProgressRing size={92} stroke={9} progress={score.score / 100}>
                <div className="score-value">{score.score}</div>
              </ProgressRing>
              <div className="score-breakdown">
                {(Object.keys(score.breakdown) as (keyof typeof score.breakdown)[]).map((key) => {
                  const value = score.breakdown[key];
                  const color =
                    value < 40 ? 'var(--danger)' : value < 70 ? 'var(--warning)' : 'var(--accent)';
                  return (
                    <div className="dist" key={key}>
                      <span className="dist-label">{SCORE_LABEL[key]}</span>
                      <div className="dist-track">
                        <span style={{ width: `${value}%`, background: color }} />
                      </div>
                      <span className="dist-value">{value}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="bars score-trend">
              {score.trend.map((t) => (
                <div className="bar-col" key={t.date} title={`${t.date} · ${t.score}`}>
                  <div
                    className={t.score ? 'bar' : 'bar empty'}
                    style={{ height: `${Math.max(4, t.score)}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="dash-divider" />
            <div className="stat-grid" style={{ marginBottom: 0 }}>
              <div className="card stat">
                <div className="stat-value">{formatMinutes(summary?.today ?? 0)}</div>
                <p className="eyebrow" style={{ marginTop: 4 }}>Logged today</p>
              </div>
              <div className="card stat">
                <div className="stat-value">{formatMinutes(summary?.week ?? 0)}</div>
                <p className="eyebrow" style={{ marginTop: 4 }}>This week</p>
              </div>
              <div className="card stat">
                <div className="stat-value">{summary?.streak ?? 0}d</div>
                <p className="eyebrow" style={{ marginTop: 4 }}>Streak</p>
              </div>
              <div className="card stat">
                <div className="stat-value">{reviews?.dueCount ?? 0}</div>
                <p className="eyebrow" style={{ marginTop: 4 }}>Due for review</p>
              </div>
            </div>
          </>
        )}
      </section>

      {/* ---------- Your groups: browse by subject ---------- */}
      <h3 style={{ marginBottom: 12 }}>Your groups</h3>
      <div className="group-tiles">
        {tiles.map(({ group, open, dueThisWeek }) => (
          <a
            key={group.id}
            className="card group-tile"
            href="/backlog"
            onClick={(e) => {
              e.preventDefault();
              navigate(`/backlog?group=${encodeURIComponent(group.id)}`);
            }}
          >
            <div className="group-tile-head">
              <span className="group-tile-mark" style={{ background: group.color }}>
                {group.keyPrefix.slice(0, 2)}
              </span>
              <span className="group-tile-name">{group.name}</span>
            </div>
            <div className="group-tile-stats">
              <div>
                <div className="group-tile-stat-value">{open}</div>
                <div className="group-tile-stat-label">Open</div>
              </div>
              <div>
                <div className="group-tile-stat-value">{dueThisWeek}</div>
                <div className="group-tile-stat-label">Due in 7d</div>
              </div>
            </div>
          </a>
        ))}

        <a
          className="card group-tile"
          href="/settings"
          onClick={(e) => {
            e.preventDefault();
            navigate('/settings');
          }}
          style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          <span style={{ color: 'var(--text-dim)', fontWeight: 600, fontSize: 13.5 }}>
            + Add a group
          </span>
        </a>
      </div>
    </>
  );
}
