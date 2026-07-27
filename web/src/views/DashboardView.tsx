import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ProgressRing } from '../components/primitives';
import { useData } from '../context/DataContext';
import { useToast } from '../context/ToastContext';
import { api, ApiError } from '../lib/api';
import { daysUntil, dueLabel, formatMinutes } from '../lib/format';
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

  const openIssues = useMemo(() => issues.filter((i) => i.status !== 'done'), [issues]);

  const dueSoon = useMemo(
    () =>
      openIssues
        .filter((i) => i.dueDate)
        .sort((a, b) => (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))
        .slice(0, 8),
    [openIssues]
  );

  const tiles = useMemo(
    () =>
      subjects.map((group) => {
        const groupIssues = openIssues.filter((i) => i.subject === group.id);
        const dueThisWeek = groupIssues.filter((i) => {
          const d = daysUntil(i.dueDate);
          return d !== null && d <= 7;
        }).length;
        return { group, open: groupIssues.length, dueThisWeek };
      }),
    [subjects, openIssues]
  );

  if (loading) return <p className="center-note">Loading your dashboard…</p>;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Dashboard</p>
        <h1 className="page-title">Dashboard</h1>
        <p className="page-sub">Your groups at a glance, and what's coming up next.</p>
      </header>

      <section className="panel coach-panel">
        <div className="coach-head">
          <span className="eyebrow">Today's briefing</span>
          {briefing && briefing.streak > 0 && <span className="chip">{briefing.streak}d streak</span>}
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
          </>
        )}
      </section>

      <div className="insight-grid">
        <section className="panel">
          <h3>Today's priorities</h3>
          {insightsLoading || !briefing ? (
            <p className="empty-note">Ranking your board…</p>
          ) : briefing.priorities.length === 0 ? (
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
          {briefing?.neglectedSubject && (
            <p className="coach-footnote">
              {getSubject(briefing.neglectedSubject.subject).name} hasn't had a focus block in{' '}
              {briefing.neglectedSubject.days} days.
            </p>
          )}
        </section>

        <section className="panel score-panel">
          <h3>Productivity score</h3>
          {insightsLoading || !score ? (
            <p className="empty-note">Crunching the numbers…</p>
          ) : !score.hasEnoughData ? (
            <p className="empty-note">
              Not enough data yet. Log a focus block or two and a score will show up here.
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
            </>
          )}
        </section>
      </div>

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

      <div className="dash-grid">
        <section className="panel">
          <h3>Due soon</h3>
          {dueSoon.length === 0 ? (
            <p className="empty-note">Nothing with a due date is outstanding. Nice.</p>
          ) : (
            dueSoon.map((issue) => {
              const overdue = (daysUntil(issue.dueDate) ?? 0) < 0;
              const group = subjects.find((s) => s.id === issue.subject);
              return (
                <div className="due-row" key={issue.id}>
                  <span
                    className="group-swatch"
                    style={{ background: group?.color ?? 'var(--text-dim)' }}
                  />
                  <span className="issue-key">{issue.key}</span>
                  <span className="due-row-title">{issue.title}</span>
                  <span className={overdue ? 'chip overdue' : 'chip'}>
                    {dueLabel(issue.dueDate)}
                  </span>
                </div>
              );
            })
          )}
        </section>

        <section className="panel">
          <h3>This week</h3>
          <div className="stat-grid" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 0 }}>
            <div className="card stat">
              <div className="stat-value">{formatMinutes(summary?.today ?? 0)}</div>
              <p className="eyebrow" style={{ marginTop: 4 }}>
                Logged today
              </p>
            </div>
            <div className="card stat">
              <div className="stat-value">{formatMinutes(summary?.week ?? 0)}</div>
              <p className="eyebrow" style={{ marginTop: 4 }}>
                This week
              </p>
            </div>
            <div className="card stat">
              <div className="stat-value">{summary?.streak ?? 0}d</div>
              <p className="eyebrow" style={{ marginTop: 4 }}>
                Streak
              </p>
            </div>
            <div className="card stat">
              <div className="stat-value">{reviews?.dueCount ?? 0}</div>
              <p className="eyebrow" style={{ marginTop: 4 }}>
                Due for review
              </p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
