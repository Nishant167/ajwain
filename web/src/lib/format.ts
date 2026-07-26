import type { IssueType, Priority, Status } from './types';

// Offered as swatches when someone creates a new group, so colors stay
// legible against both the light and dark surface without needing a full
// color picker.
export const SUBJECT_COLOR_PALETTE = [
  '#5e4db2', '#1d7088', '#9e4770', '#97643c',
  '#2f6f4e', '#a54800', '#1b5e8c', '#7a3e9d',
  '#b5473d', '#4a6741',
];

export const TYPES: Record<IssueType, string> = {
  topic: 'Topic',
  assignment: 'Assignment',
  exam: 'Exam',
  reading: 'Reading',
};

export const PRIORITIES: Record<Priority, string> = {
  highest: 'Highest',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const STATUSES: { key: Status; label: string }[] = [
  { key: 'todo', label: 'To study' },
  { key: 'inprogress', label: 'In progress' },
  { key: 'inreview', label: 'In review' },
  { key: 'done', label: 'Mastered' },
];

export const STATUS_LABEL: Record<Status, string> = {
  todo: 'To study',
  inprogress: 'In progress',
  inreview: 'In review',
  done: 'Mastered',
};

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function dayOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const a = new Date(`${todayISO()}T00:00:00`);
  const b = new Date(`${date}T00:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function dueLabel(date: string | null): string {
  const d = daysUntil(date);
  if (d === null) return 'No date';
  if (d < 0) return `${Math.abs(d)}d overdue`;
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d < 7) return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatMinutes(minutes: number): string {
  if (!minutes) return '0m';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function subtaskProgress(subtasks: { done: boolean }[]): number {
  if (!subtasks.length) return 0;
  return Math.round((subtasks.filter((s) => s.done).length / subtasks.length) * 100);
}
