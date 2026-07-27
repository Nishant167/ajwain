import { useMemo } from 'react';
import { useData } from '../context/DataContext';
import { STATUS_LABEL, dayOffset, formatMinutes } from '../lib/format';
import type { Status } from '../lib/types';

const STATUS_COLOR: Record<Status, string> = {
  todo: 'var(--text-dim)',
  inprogress: 'var(--accent)',
  inreview: 'var(--warning)',
  done: 'var(--positive)',
};

export function ReportsView() {
  const { summary, issues, loading, subjects, settings } = useData();

  const days = useMemo(() => {
    const map = new Map((summary?.byDay ?? []).map((d) => [d.date, d.minutes]));
    return Array.from({ length: 14 }, (_, i) => {
      const date = dayOffset(-(13 - i));
      return { date, minutes: map.get(date) ?? 0 };
    });
  }, [summary]);

  if (loading || !summary) return <p className="center-note">Crunching your numbers…</p>;

  const peak = Math.max(1, ...days.map((d) => d.minutes));
  const doneCount = issues.filter((i) => i.status === 'done').length;
  const subjectTotal = summary.bySubject.reduce((sum, s) => sum + s.minutes, 0) || 1;
  const tracked = issues
    .filter((i) => i.loggedMinutes > 0)
    .sort((a, b) => b.loggedMinutes - a.loggedMinutes)
    .slice(0, 6);

  const stats = [
    { value: formatMinutes(summary.today), label: 'Logged today' },
    { value: formatMinutes(summary.week), label: 'This week' },
    { value: `${summary.streak}d`, label: 'Streak' },
    { value: `${doneCount}/${issues.length}`, label: 'Mastered' },
  ];

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Reports</p>
        <h1 className="page-title">Reports</h1>
        <p className="page-sub">Everything here is built from focus blocks you actually finished.</p>
      </header>

      <div className="stat-grid">
        {stats.map((s) => (
          <div className="card stat" key={s.label}>
            <div className="stat-value">{s.value}</div>
            <p className="eyebrow" style={{ marginTop: 4 }}>
              {s.label}
            </p>
          </div>
        ))}
      </div>

      <div className="report-grid">
        <section className="panel">
          <h3>Study time — last 14 days</h3>
          <div className="bars">
            {days.map((d) => (
              <div className="bar-col" key={d.date} title={`${d.date} · ${formatMinutes(d.minutes)}`}>
                <div
                  className={d.minutes ? 'bar' : 'bar empty'}
                  style={{ height: d.minutes ? `${Math.max(4, (d.minutes / peak) * 100)}%` : '4px' }}
                />
                <span className="bar-label">{Number(d.date.slice(8))}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <h3>Where issues stand</h3>
          {(['todo', 'inprogress', 'inreview', 'done'] as Status[]).map((status) => {
            const count = summary.byStatus.find((s) => s.status === status)?.count ?? 0;
            const pct = issues.length ? (count / issues.length) * 100 : 0;
            return (
              <div className="dist" key={status}>
                <span className="dist-label">{STATUS_LABEL[status]}</span>
                <div className="dist-track">
                  <span style={{ width: `${pct}%`, background: STATUS_COLOR[status] }} />
                </div>
                <span className="dist-value">{count}</span>
              </div>
            );
          })}
        </section>

        <section className="panel">
          <h3>Time by group</h3>
          {summary.bySubject.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
              Finish a focus block to see your group split.
            </p>
          ) : (
            subjects.map((group) => {
              const minutes = summary.bySubject.find((s) => s.subject === group.id)?.minutes ?? 0;
              return (
                <div className="dist" key={group.id}>
                  <span className="dist-label">
                    <span
                      className="subject-dot"
                      style={{ background: group.color }}
                    />
                    {group.name}
                  </span>
                  <div className="dist-track">
                    <span
                      style={{
                        width: `${(minutes / subjectTotal) * 100}%`,
                        background: group.color,
                      }}
                    />
                  </div>
                  <span className="dist-value">{formatMinutes(minutes)}</span>
                </div>
              );
            })
          )}
        </section>

        <section className="panel">
          <h3>Estimate accuracy</h3>
          {tracked.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
              No time logged against an issue yet.
            </p>
          ) : (
            tracked.map((issue) => {
              const estimate = issue.estimateH * 60;
              const pct = estimate ? Math.min(100, (issue.loggedMinutes / estimate) * 100) : 100;
              const over = estimate > 0 && issue.loggedMinutes > estimate;
              return (
                <div className="dist" key={issue.id} title={issue.title}>
                  <span className="dist-label issue-key">{issue.key}</span>
                  <div className="dist-track">
                    <span
                      style={{
                        width: `${pct}%`,
                        background: over ? 'var(--warning)' : 'var(--accent)',
                      }}
                    />
                  </div>
                  <span className="dist-value">{formatMinutes(issue.loggedMinutes)}</span>
                </div>
              );
            })
          )}
        </section>
      </div>
    </>
  );
}
