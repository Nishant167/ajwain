import { dueLabel, daysUntil, formatMinutes, subtaskProgress } from '../lib/format';
import type { Issue } from '../lib/types';
import { PriorityIcon, ProgressRing, SubjectTag, TypeIcon } from './primitives';

type Props = {
  issue: Issue;
  onOpen: (id: string) => void;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  dragging: boolean;
};

export function IssueCard({ issue, onOpen, onDragStart, onDragEnd, dragging }: Props) {
  const estimateMinutes = issue.estimateH * 60;
  const ratio = estimateMinutes ? issue.loggedMinutes / estimateMinutes : issue.loggedMinutes ? 1 : 0;
  const overdue = (daysUntil(issue.dueDate) ?? 0) < 0 && issue.status !== 'done';
  const steps = issue.subtasks.length;
  const stepsDone = issue.subtasks.filter((s) => s.done).length;

  const classes = ['issue-card'];
  if (dragging) classes.push('dragging');
  if (issue.status === 'done') classes.push('done');

  return (
    <article
      className={classes.join(' ')}
      draggable
      onDragStart={() => onDragStart(issue.id)}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(issue.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(issue.id);
        }
      }}
      tabIndex={0}
      role="button"
      aria-label={`${issue.key}: ${issue.title}`}
    >
      <div className="issue-card-top">
        <TypeIcon type={issue.type} />
        <SubjectTag subject={issue.subject} />
        <span style={{ flex: 1 }} />
        <PriorityIcon priority={issue.priority} />
      </div>

      <h3 className="issue-card-title">{issue.title}</h3>

      <div className="issue-card-foot">
        <span className="issue-key">{issue.key}</span>
        <span className={overdue ? 'chip overdue' : 'chip'}>{dueLabel(issue.dueDate)}</span>
        <span style={{ flex: 1 }} />
        {steps > 0 && (
          <span className="issue-key" title={`${stepsDone} of ${steps} steps done`}>
            {stepsDone}/{steps}
          </span>
        )}
        <span title={`${formatMinutes(issue.loggedMinutes)} logged of ${issue.estimateH}h estimated`}>
          <ProgressRing size={22} stroke={3} progress={ratio} />
        </span>
      </div>

      {steps > 0 && (
        <div className="meter positive" style={{ marginTop: 10 }} aria-hidden>
          <span style={{ width: `${subtaskProgress(issue.subtasks)}%` }} />
        </div>
      )}
    </article>
  );
}
