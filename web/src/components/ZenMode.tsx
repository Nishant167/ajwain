import { useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useTimer } from '../context/TimerContext';
import { formatClock } from '../lib/format';
import { ProgressRing, SubjectTag, TypeIcon } from './primitives';

export function ZenMode() {
  const { activeIssue } = useData();
  const { remaining, total, running, toggle, reset, mode, setZen } = useTimer();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setZen]);

  return (
    <div className="zen" role="dialog" aria-modal="true" aria-label="Zero distraction mode">
      <button className="btn btn-secondary zen-exit" onClick={() => setZen(false)}>
        Exit
      </button>

      <ProgressRing size={300} stroke={8} progress={1 - remaining / total}>
        <div className="ring-time">{formatClock(remaining)}</div>
        <div className="ring-label">{mode === 'focus' ? 'Focus session' : 'Break'}</div>
      </ProgressRing>

      {activeIssue ? (
        <div className="zen-issue">
          <TypeIcon type={activeIssue.type} />
          <div>
            <div style={{ fontWeight: 700 }}>{activeIssue.title}</div>
            <div style={{ display: 'flex', gap: 10, marginTop: 2 }}>
              <span className="issue-key">{activeIssue.key}</span>
              <SubjectTag subject={activeIssue.subject} />
            </div>
          </div>
        </div>
      ) : (
        <div className="zen-issue">No issue selected</div>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        <button className="btn btn-secondary" onClick={reset}>
          Reset
        </button>
        <button className="btn btn-primary" onClick={toggle}>
          {running ? 'Pause' : remaining < total ? 'Resume' : 'Start'}
        </button>
      </div>
    </div>
  );
}
