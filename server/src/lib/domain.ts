import { z } from 'zod';
import { db } from '../db.js';

export const TYPES = ['topic', 'assignment', 'exam', 'reading'] as const;
export const STATUSES = ['todo', 'inprogress', 'inreview', 'done'] as const;
export const PRIORITIES = ['highest', 'high', 'medium', 'low'] as const;

const DEFAULT_SUBJECTS = [
  { id: 'math', name: 'Math', keyPrefix: 'MATH', color: '#5e4db2' },
  { id: 'science', name: 'Science', keyPrefix: 'SCI', color: '#1d7088' },
  { id: 'history', name: 'History', keyPrefix: 'HIST', color: '#9e4770' },
  { id: 'literature', name: 'Literature', keyPrefix: 'LIT', color: '#97643c' },
];

export const subtaskInput = z.object({
  title: z.string().min(1).max(200),
  done: z.boolean().optional().default(false),
});

// Subject is validated as "does a group with this id exist for this user?"
// (see requireSubject below) rather than a fixed enum, so people can add
// their own groups instead of picking from a static list.
export const issueInput = z.object({
  title: z.string().min(1).max(300),
  description: z.string().max(5000).optional().default(''),
  subject: z.string().min(1),
  type: z.enum(TYPES),
  status: z.enum(STATUSES).optional().default('todo'),
  priority: z.enum(PRIORITIES).optional().default('medium'),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  estimateH: z.number().min(0).max(999).optional().default(0),
  inSprint: z.boolean().optional().default(true),
  subtasks: z.array(subtaskInput).optional().default([]),
});

export const issuePatch = issueInput.partial();

export type SubjectRow = {
  id: string;
  user_id: string;
  name: string;
  key_prefix: string;
  color: string;
  position: number;
  created_at: string;
};

function shapeSubject(row: SubjectRow) {
  return { id: row.id, name: row.name, keyPrefix: row.key_prefix, color: row.color, position: row.position };
}

/** Every group (aka "subject") a user has, in display order. */
export function listSubjects(userId: string) {
  const rows = db
    .prepare('SELECT * FROM subjects WHERE user_id = ? ORDER BY position, created_at')
    .all(userId) as SubjectRow[];
  return rows.map(shapeSubject);
}

export function getSubject(userId: string, id: string): SubjectRow | undefined {
  return db
    .prepare('SELECT * FROM subjects WHERE user_id = ? AND id = ?')
    .get(userId, id) as SubjectRow | undefined;
}

/** New accounts start with the same four groups the app used to hardcode. */
export function ensureDefaultSubjects(userId: string) {
  const existing = db.prepare('SELECT 1 FROM subjects WHERE user_id = ? LIMIT 1').get(userId);
  if (existing) return;
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO subjects (id, user_id, name, key_prefix, color, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const run = db.transaction(() => {
    DEFAULT_SUBJECTS.forEach((s, i) => insert.run(s.id, userId, s.name, s.keyPrefix, s.color, i, now));
  });
  run();
}

function slugify(name: string): string {
  const base = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return base || 'group';
}

export function createSubject(
  userId: string,
  data: { name: string; keyPrefix: string; color: string }
) {
  const base = slugify(data.name);
  let id = base;
  let n = 2;
  while (getSubject(userId, id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  const maxPos = db
    .prepare('SELECT COALESCE(MAX(position), -1) AS m FROM subjects WHERE user_id = ?')
    .get(userId) as { m: number };
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO subjects (id, user_id, name, key_prefix, color, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, userId, data.name, data.keyPrefix.toUpperCase(), data.color, maxPos.m + 1, now);
  return shapeSubject(getSubject(userId, id)!);
}

export function updateSubject(
  userId: string,
  id: string,
  patch: { name?: string; keyPrefix?: string; color?: string; position?: number }
) {
  const existing = getSubject(userId, id);
  if (!existing) return undefined;
  db.prepare(
    `UPDATE subjects SET name = ?, key_prefix = ?, color = ?, position = ?
     WHERE user_id = ? AND id = ?`
  ).run(
    patch.name ?? existing.name,
    (patch.keyPrefix ?? existing.key_prefix).toUpperCase(),
    patch.color ?? existing.color,
    patch.position ?? existing.position,
    userId,
    id
  );
  return shapeSubject(getSubject(userId, id)!);
}

/** Groups still holding issues can't be deleted, mirroring how Jira protects non-empty projects. */
export function subjectInUse(userId: string, id: string): boolean {
  const row = db
    .prepare('SELECT 1 FROM issues WHERE user_id = ? AND subject = ? LIMIT 1')
    .get(userId, id);
  return !!row;
}

export function deleteSubject(userId: string, id: string): boolean {
  const info = db.prepare('DELETE FROM subjects WHERE user_id = ? AND id = ?').run(userId, id);
  return info.changes > 0;
}

type IssueRow = {
  id: string;
  key: string;
  title: string;
  description: string;
  subject: string;
  type: string;
  status: string;
  priority: string;
  due_date: string | null;
  estimate_h: number;
  in_sprint: number;
  position: number;
  created_at: string;
  updated_at: string;
};

/** Next per-subject issue number, e.g. MATH-7. Counters are per user. */
export function nextKey(userId: string, subject: string): string {
  const row = db
    .prepare('SELECT value FROM key_counters WHERE user_id = ? AND subject = ?')
    .get(userId, subject) as { value: number } | undefined;
  const next = (row?.value ?? 0) + 1;
  db.prepare(
    `INSERT INTO key_counters (user_id, subject, value) VALUES (?, ?, ?)
     ON CONFLICT(user_id, subject) DO UPDATE SET value = excluded.value`
  ).run(userId, subject, next);
  const group = getSubject(userId, subject);
  return `${group?.key_prefix ?? subject.slice(0, 4).toUpperCase()}-${next}`;
}

/** Issue plus its subtasks and total logged minutes, in the shape the client expects. */
export function hydrateIssue(userId: string, row: IssueRow) {
  const subtasks = db
    .prepare('SELECT id, title, done, position FROM subtasks WHERE issue_id = ? ORDER BY position')
    .all(row.id) as { id: string; title: string; done: number; position: number }[];

  const logged = db
    .prepare('SELECT COALESCE(SUM(minutes), 0) AS m FROM worklog WHERE user_id = ? AND issue_id = ?')
    .get(userId, row.id) as { m: number };

  return {
    id: row.id,
    key: row.key,
    title: row.title,
    description: row.description,
    subject: row.subject,
    type: row.type,
    status: row.status,
    priority: row.priority,
    dueDate: row.due_date,
    estimateH: row.estimate_h,
    inSprint: !!row.in_sprint,
    position: row.position,
    loggedMinutes: logged.m,
    subtasks: subtasks.map((s) => ({ id: s.id, title: s.title, done: !!s.done })),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getIssueRow(userId: string, issueId: string): IssueRow | undefined {
  return db
    .prepare('SELECT * FROM issues WHERE id = ? AND user_id = ?')
    .get(issueId, userId) as IssueRow | undefined;
}

export function replaceSubtasks(
  issueId: string,
  subtasks: { title: string; done?: boolean }[]
) {
  db.prepare('DELETE FROM subtasks WHERE issue_id = ?').run(issueId);
  const insert = db.prepare(
    'INSERT INTO subtasks (id, issue_id, title, done, position) VALUES (?, ?, ?, ?, ?)'
  );
  subtasks.forEach((s, i) => {
    insert.run(crypto.randomUUID(), issueId, s.title, s.done ? 1 : 0, i);
  });
}
