import { useEffect, useState } from 'react';
import type { IssueType, Priority, Subject } from '../lib/types';
import { PRIORITIES, TYPES } from '../lib/format';
import { useData } from '../context/DataContext';

export function SubjectTag({ subject, label = true }: { subject: Subject; label?: boolean }) {
  const { getSubject } = useData();
  const group = getSubject(subject);
  return (
    <span className="subject-tag">
      <span className="subject-dot" style={{ background: group.color }} />
      {label && group.name}
    </span>
  );
}

const TYPE_PATHS: Record<IssueType, string> = {
  topic: 'M4 6h16M4 12h16M4 18h9',
  assignment: 'M5 12.5l4.5 4.5L19 7',
  exam: 'M12 4v16M4 12h16',
  reading: 'M4 5h7v14H4zM13 5h7v14h-7z',
};

export function TypeIcon({ type }: { type: IssueType }) {
  return (
    <span className="type-icon" title={TYPES[type]} aria-label={TYPES[type]}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d={TYPE_PATHS[type]} />
      </svg>
    </span>
  );
}

const PRIORITY_COLOR: Record<Priority, string> = {
  highest: 'var(--danger)',
  high: 'var(--warning)',
  medium: 'var(--text-muted)',
  low: 'var(--text-dim)',
};

export function PriorityIcon({ priority }: { priority: Priority }) {
  const down = priority === 'low';
  return (
    <svg
      viewBox="0 0 24 24"
      width="14"
      height="14"
      fill="none"
      stroke={PRIORITY_COLOR[priority]}
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-label={`${PRIORITIES[priority]} priority`}
    >
      {down ? <path d="M12 5v13M6 12l6 6 6-6" /> : <path d="M12 19V6M6 12l6-6 6 6" />}
      {priority === 'highest' && <path d="M6 16l6-6 6 6" opacity="0.5" />}
    </svg>
  );
}

/**
 * The app's signature element, styled as a growth ring — a tree's
 * cross-section, where each ring is a season of growth — rather than a flat
 * SaaS progress bar. Used small on issue cards (time logged vs. estimate)
 * and large in Focus view (the session timer) and the productivity score.
 */
export function ProgressRing({
  size,
  stroke,
  progress,
  estimateMark,
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  estimateMark?: number;
  children?: React.ReactNode;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  const gradientId = `growth-ring-${size}-${stroke}`;

  // Grows in from empty on first mount, like a real ring forming, rather
  // than just appearing pre-filled. Subsequent value changes (e.g. a Focus
  // countdown ticking down) animate on their own via the CSS transition.
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const displayed = grown ? clamped : 0;

  return (
    <div className="ring-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="var(--ring-from)" />
            <stop offset="100%" stopColor="var(--ring-to)" />
          </linearGradient>
        </defs>
        {/* faint inner growth rings — purely a cross-section texture */}
        {[0.72, 0.86].map((f) => (
          <circle
            key={f}
            className="ring-growth-line"
            cx={size / 2}
            cy={size / 2}
            r={radius * f}
            strokeWidth={1}
          />
        ))}
        <circle
          className="ring-track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
        />
        {estimateMark !== undefined && estimateMark > 0 && estimateMark < 1 && (
          <circle
            className="ring-estimate"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            strokeWidth={stroke}
            strokeDasharray={`2 ${circumference}`}
            strokeDashoffset={-estimateMark * circumference}
          />
        )}
        <circle
          className="ring-progress"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={stroke}
          stroke={`url(#${gradientId})`}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - displayed)}
        />
      </svg>
      {children && <div className="ring-center">{children}</div>}
    </div>
  );
}

export function Check({ done, onClick }: { done: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={done ? 'check done' : 'check'}
      onClick={onClick}
      aria-pressed={done}
      aria-label={done ? 'Mark step as not done' : 'Mark step as done'}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7" />
      </svg>
    </button>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={on ? 'switch on' : 'switch'}
      onClick={onChange}
    />
  );
}
