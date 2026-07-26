import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import {
  getIssueRow,
  getSubject,
  hydrateIssue,
  issueInput,
  issuePatch,
  nextKey,
  replaceSubtasks,
} from '../lib/domain.js';
import { ensureCard, removeCard } from '../lib/reviews.js';

export const issuesRouter = Router();
issuesRouter.use(requireAuth);

issuesRouter.get('/', (req: AuthedRequest, res) => {
  const rows = db
    .prepare('SELECT * FROM issues WHERE user_id = ? ORDER BY position, created_at')
    .all(req.userId!) as any[];
  res.json({ issues: rows.map((r) => hydrateIssue(req.userId!, r)) });
});

issuesRouter.post('/', (req: AuthedRequest, res) => {
  const parsed = issueInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const data = parsed.data;
  if (!getSubject(req.userId!, data.subject)) {
    return res.status(400).json({ error: 'Pick a group that exists.' });
  }
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const create = db.transaction(() => {
    db.prepare(
      `INSERT INTO issues
        (id, user_id, key, title, description, subject, type, status, priority,
         due_date, estimate_h, in_sprint, position, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id, req.userId!, nextKey(req.userId!, data.subject), data.title, data.description,
      data.subject, data.type, data.status, data.priority,
      data.dueDate ?? null, data.estimateH, data.inSprint ? 1 : 0, 0, now, now
    );
    replaceSubtasks(id, data.subtasks);
  });
  create();

  // An issue created straight into Mastered enters the review cycle immediately.
  if (data.status === 'done') ensureCard(req.userId!, id);

  res.status(201).json({ issue: hydrateIssue(req.userId!, getIssueRow(req.userId!, id)!) });
});

issuesRouter.patch('/:id', (req: AuthedRequest, res) => {
  const existing = getIssueRow(req.userId!, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Issue not found.' });

  const parsed = issuePatch.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const d = parsed.data;
  if (d.subject && !getSubject(req.userId!, d.subject)) {
    return res.status(400).json({ error: 'Pick a group that exists.' });
  }

  const update = db.transaction(() => {
    // Changing subject re-keys the issue so keys always match their subject.
    const key = d.subject && d.subject !== existing.subject
      ? nextKey(req.userId!, d.subject)
      : existing.key;

    db.prepare(
      `UPDATE issues SET
         key = ?, title = ?, description = ?, subject = ?, type = ?, status = ?,
         priority = ?, due_date = ?, estimate_h = ?, in_sprint = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      key,
      d.title ?? existing.title,
      d.description ?? existing.description,
      d.subject ?? existing.subject,
      d.type ?? existing.type,
      d.status ?? existing.status,
      d.priority ?? existing.priority,
      d.dueDate === undefined ? existing.due_date : d.dueDate,
      d.estimateH ?? existing.estimate_h,
      d.inSprint === undefined ? existing.in_sprint : d.inSprint ? 1 : 0,
      new Date().toISOString(),
      req.params.id,
      req.userId!
    );

    if (d.subtasks) replaceSubtasks(req.params.id, d.subtasks);

    // Completing an issue completes its checklist.
    if (d.status === 'done') {
      db.prepare('UPDATE subtasks SET done = 1 WHERE issue_id = ?').run(req.params.id);
    }
  });
  update();

  // Keep the review card in step with mastery: mastering an issue schedules its
  // first review; moving it back out of Mastered retires the card.
  if (d.status !== undefined) {
    const finalStatus = getIssueRow(req.userId!, req.params.id)?.status;
    if (finalStatus === 'done') ensureCard(req.userId!, req.params.id);
    else if (existing.status === 'done') removeCard(req.userId!, req.params.id);
  }

  res.json({ issue: hydrateIssue(req.userId!, getIssueRow(req.userId!, req.params.id)!) });
});

const reorder = z.object({
  ids: z.array(z.string()),
});

issuesRouter.post('/reorder', (req: AuthedRequest, res) => {
  const parsed = reorder.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Send an array of issue ids.' });

  const stmt = db.prepare('UPDATE issues SET position = ? WHERE id = ? AND user_id = ?');
  const run = db.transaction(() => {
    parsed.data.ids.forEach((id, i) => stmt.run(i, id, req.userId!));
  });
  run();
  res.json({ ok: true });
});

issuesRouter.delete('/:id', (req: AuthedRequest, res) => {
  const info = db
    .prepare('DELETE FROM issues WHERE id = ? AND user_id = ?')
    .run(req.params.id, req.userId!);
  if (info.changes === 0) return res.status(404).json({ error: 'Issue not found.' });
  res.json({ ok: true });
});
