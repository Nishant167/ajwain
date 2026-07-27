import { ProgressRing, SubjectTag, TypeIcon } from '../components/primitives';
import { useData } from '../context/DataContext';
import { useTimer } from '../context/TimerContext';
import { formatClock, formatMinutes, todayISO } from '../lib/format';

export function FocusView() {
  const { issues, worklog, activeIssue, setActiveIssueId, settings } = useData();
  const { mode, remaining, total, running, toggle, reset, setMode, setZen } = useTimer();

  const openIssues = issues.filter((i) => i.status !== 'done');
  const todayEntries = worklog.filter((w) => w.loggedOn === todayISO());
  const todayMinutes = todayEntries.reduce((sum, w) => sum + w.minutes, 0);

  const estimateMinutes = (activeIssue?.estimateH ?? 0) * 60;
  const loggedRatio = estimateMinutes
    ? (activeIssue?.loggedMinutes ?? 0) / estimateMinutes
    : 0;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Focus</p>
        <h1 className="page-title">Focus</h1>
        <p className="page-sub">
          Finished blocks are logged against the issue you pick, and roll into Reports.
        </p>
      </header>

      <div className="focus-layout">
        <section className="panel timer-panel">
          <div className="segmented" role="tablist" aria-label="Timer mode">
            <button
              role="tab"
              aria-selected={mode === 'focus'}
              className={mode === 'focus' ? 'active' : ''}
              onClick={() => setMode('focus')}
            >
              Focus
            </button>
            <button
              role="tab"
              aria-selected={mode === 'break'}
              className={mode === 'break' ? 'active' : ''}
              onClick={() => setMode('break')}
            >
              Break
            </button>
          </div>

          <ProgressRing size={232} stroke={8} progress={1 - remaining / total}>
            <div className="ring-time">{formatClock(remaining)}</div>
            <div className="ring-label">
              {mode === 'focus' ? `${settings.focusMin} min block` : `${settings.breakMin} min break`}
            </div>
          </ProgressRing>

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-secondary" onClick={reset}>
              Reset
            </button>
            <button className="btn btn-primary" onClick={toggle} style={{ minWidth: 110 }}>
              {running ? 'Pause' : remaining < total ? 'Resume' : 'Start'}
            </button>
            <button className="btn btn-secondary" onClick={() => setZen(true)}>
              Zero distraction
            </button>
          </div>
        </section>

        <div>
          <section className="panel" style={{ marginBottom: 18 }}>
            <h3>Working on</h3>
            <select
              className="select"
              value={activeIssue?.id ?? ''}
              onChange={(e) => setActiveIssueId(e.target.value || null)}
              aria-label="Choose the issue to log work against"
              style={{ marginBottom: 12 }}
            >
              {openIssues.length === 0 && <option value="">No open issues</option>}
              {openIssues.map((issue) => (
                <option key={issue.id} value={issue.id}>
                  {issue.key} · {issue.title}
                </option>
              ))}
            </select>

            {activeIssue ? (
              <div className="now-playing">
                <TypeIcon type={activeIssue.type} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{activeIssue.title}</div>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 3 }}>
                    <span className="issue-key">{activeIssue.key}</span>
                    <SubjectTag subject={activeIssue.subject} label={false} />
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {formatMinutes(activeIssue.loggedMinutes)} of {activeIssue.estimateH}h
                    </span>
                  </div>
                </div>
                <ProgressRing size={34} stroke={4} progress={loggedRatio} />
              </div>
            ) : (
              <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>
                Create an issue to start tracking time against it.
              </p>
            )}
          </section>

          <section className="panel">
            <h3>Today</h3>
            <div className="mono" style={{ fontSize: 24, fontWeight: 500 }}>
              {formatMinutes(todayMinutes)}
            </div>
            <p style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 10 }}>
              {todayEntries.length} block{todayEntries.length === 1 ? '' : 's'} completed
            </p>
            {todayEntries.length === 0 ? (
              <p style={{ fontSize: 12.5, color: 'var(--text-dim)' }}>
                Nothing logged yet. Finish a block and it shows up here.
              </p>
            ) : (
              todayEntries.slice(0, 8).map((entry) => (
                <div className="log-line" key={entry.id}>
                  <span className="issue-key">{entry.issueKey ?? 'Unassigned'}</span>
                  <span className="mono" style={{ color: 'var(--text-muted)' }}>
                    {entry.minutes}m
                  </span>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </>
  );
}
