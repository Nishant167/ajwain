import { useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useTimer } from '../context/TimerContext';
import {
  PRIORITIES,
  STATUSES,
  TYPES,
  dueLabel,
  formatMinutes,
} from '../lib/format';
import type { Issue, IssueType, Priority, Status } from '../lib/types';
import { Check, PriorityIcon, ProgressRing, SubjectTag, TypeIcon } from './primitives';

export function IssueDialog({
  issue,
  onClose,
  onStartFocus,
}: {
  issue: Issue;
  onClose: () => void;
  onStartFocus: () => void;
}) {
  const { updateIssue, deleteIssue, toggleSubtask, subjects } = useData();
  const { setMode, start } = useTimer();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const estimateMinutes = issue.estimateH * 60;
  const ratio = estimateMinutes
    ? issue.loggedMinutes / estimateMinutes
    : issue.loggedMinutes
      ? 1
      : 0;
  const over = estimateMinutes > 0 && issue.loggedMinutes > estimateMinutes;
  const stepsDone = issue.subtasks.filter((s) => s.done).length;

  return (
    <div
      className="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`${issue.key} details`}>
        <header className="dialog-head">
          <TypeIcon type={issue.type} />
          <span className="issue-key">{issue.key}</span>
          <SubjectTag subject={issue.subject} />
          <span style={{ flex: 1 }} />
          <button
            className="btn btn-danger"
            onClick={() => {
              void deleteIssue(issue.id);
              onClose();
            }}
          >
            Delete
          </button>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </header>

        <h2 className="dialog-title">{issue.title}</h2>

        <div className="dialog-grid">
          <div>
            <p className="eyebrow" style={{ marginBottom: 8 }}>
              Description
            </p>
            <p className="description">
              {issue.description || 'No description yet. Add one from the create form.'}
            </p>

            <p className="eyebrow" style={{ marginBottom: 8 }}>
              Steps
            </p>
            {issue.subtasks.length === 0 ? (
              <p style={{ color: 'var(--text-dim)', fontSize: 13 }}>No steps on this issue.</p>
            ) : (
              <>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    marginBottom: 10,
                    fontSize: 12.5,
                    color: 'var(--text-muted)',
                  }}
                >
                  <span>
                    {stepsDone} of {issue.subtasks.length} done
                  </span>
                  <div className="meter positive" style={{ flex: 1 }}>
                    <span style={{ width: `${(stepsDone / issue.subtasks.length) * 100}%` }} />
                  </div>
                </div>
                {issue.subtasks.map((sub, index) => (
                  <div key={sub.id} className={sub.done ? 'subtask done' : 'subtask'}>
                    <Check done={sub.done} onClick={() => void toggleSubtask(issue, index)} />
                    <span className="subtask-label">{sub.title}</span>
                  </div>
                ))}
              </>
            )}
          </div>

          <aside>
            <div className="detail-panel">
              <p className="eyebrow" style={{ marginBottom: 10 }}>
                Details
              </p>

              <div className="detail-row">
                <span className="detail-label">Status</span>
                <select
                  className="select"
                  value={issue.status}
                  onChange={(e) => void updateIssue(issue.id, { status: e.target.value as Status })}
                >
                  {STATUSES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="detail-row">
                <span className="detail-label">Priority</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <PriorityIcon priority={issue.priority} />
                  <select
                    className="select"
                    value={issue.priority}
                    onChange={(e) =>
                      void updateIssue(issue.id, { priority: e.target.value as Priority })
                    }
                  >
                    {Object.entries(PRIORITIES).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="detail-row">
                <span className="detail-label">Group</span>
                <select
                  className="select"
                  value={issue.subject}
                  onChange={(e) =>
                    void updateIssue(issue.id, { subject: e.target.value })
                  }
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="detail-row">
                <span className="detail-label">Type</span>
                <select
                  className="select"
                  value={issue.type}
                  onChange={(e) => void updateIssue(issue.id, { type: e.target.value as IssueType })}
                >
                  {Object.entries(TYPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="detail-row">
                <span className="detail-label">Due</span>
                <input
                  className="input"
                  type="date"
                  value={issue.dueDate ?? ''}
                  onChange={(e) => void updateIssue(issue.id, { dueDate: e.target.value || null })}
                />
              </div>

              <div className="detail-row">
                <span className="detail-label">Estimate</span>
                <input
                  className="input"
                  type="number"
                  min={0}
                  step={0.5}
                  value={issue.estimateH}
                  onChange={(e) =>
                    void updateIssue(issue.id, { estimateH: Number(e.target.value) || 0 })
                  }
                />
              </div>

              <div className="detail-row">
                <span className="detail-label">Sprint</span>
                <button
                  className="btn btn-secondary"
                  onClick={() => void updateIssue(issue.id, { inSprint: !issue.inSprint })}
                >
                  {issue.inSprint ? 'Move to backlog' : 'Add to this week'}
                </button>
              </div>
            </div>

            <div className="detail-panel" style={{ marginTop: 14 }}>
              <p className="eyebrow" style={{ marginBottom: 12 }}>
                Time tracking
              </p>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <ProgressRing size={62} stroke={6} progress={ratio} />
                <div>
                  <div className="mono" style={{ fontSize: 16, fontWeight: 500 }}>
                    {formatMinutes(issue.loggedMinutes)}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    of {issue.estimateH}h estimated
                  </div>
                  {over && (
                    <div style={{ fontSize: 12, color: 'var(--warning)', fontWeight: 600 }}>
                      Over estimate
                    </div>
                  )}
                </div>
              </div>
              <button
                className="btn btn-primary"
                style={{ width: '100%', marginTop: 14 }}
                onClick={() => {
                  onStartFocus();
                  setMode('focus');
                  start();
                  onClose();
                }}
              >
                Start focus on this issue
              </button>
              <p style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 8 }}>
                Due {dueLabel(issue.dueDate)}
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
