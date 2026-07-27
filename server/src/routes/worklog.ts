import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireAuth, type AuthedRequest } from '../lib/auth.js';
import { getIssueRow, listSubjects } from '../lib/domain.js';

export const worklogRouter = Router();
worklogRouter.use(requireAuth);

const logInput = z.object({
  issueId: z.string().nullable().optional(),
  minutes: z.number().int().min(1).max(600),
  loggedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

worklogRouter.get('/', (req: AuthedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT w.id, w.issue_id AS issueId, w.subject, w.minutes, w.logged_on AS loggedOn,
              i.key AS issueKey, i.title AS issueTitle
       FROM worklog w LEFT JOIN issues i ON i.id = w.issue_id
       WHERE w.user_id = ? ORDER BY w.logged_on DESC, w.created_at DESC`
    )
    .all(req.userId!);
  res.json({ worklog: rows });
});

worklogRouter.post('/', (req: AuthedRequest, res) => {
  const parsed = logInput.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0].message });
  }
  const { issueId, minutes } = parsed.data;
  const loggedOn = parsed.data.loggedOn ?? new Date().toISOString().slice(0, 10);

  let subject = listSubjects(req.userId!)[0]?.id;
  if (issueId) {
    const issue = getIssueRow(req.userId!, issueId);
    if (!issue) return res.status(404).json({ error: 'Issue not found.' });
    subject = issue.subject;
    // Logging work against an untouched issue moves it into progress.
    if (issue.status === 'todo') {
      db.prepare('UPDATE issues SET status = ?, updated_at = ? WHERE id = ?')
        .run('inprogress', new Date().toISOString(), issueId);
    }
  }
  if (!subject) {
    return res.status(400).json({ error: 'Create a group before logging time.' });
  }

  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO worklog (id, user_id, issue_id, subject, minutes, logged_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.userId!, issueId ?? null, subject, minutes, loggedOn, new Date().toISOString());

  res.status(201).json({ id, minutes, loggedOn, subject, issueId: issueId ?? null });
});

/** Pre-aggregated numbers for the Reports view. */
worklogRouter.get('/summary', (req: AuthedRequest, res) => {
  const byDay = db
    .prepare(
      `SELECT logged_on AS date, SUM(minutes) AS minutes FROM worklog
       WHERE user_id = ? GROUP BY logged_on ORDER BY logged_on`
    )
    .all(req.userId!) as { date: string; minutes: number }[];

  const bySubject = db
    .prepare(
      `SELECT subject, SUM(minutes) AS minutes FROM worklog
       WHERE user_id = ? GROUP BY subject`
    )
    .all(req.userId!) as { subject: string; minutes: number }[];

  const byStatus = db
    .prepare('SELECT status, COUNT(*) AS count FROM issues WHERE user_id = ? GROUP BY status')
    .all(req.userId!) as { status: string; count: number }[];

  const totals = new Map(byDay.map((d) => [d.date, d.minutes]));
  const day = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  let streak = 0;
  for (let i = 0; i < 400; i++) {
    if (totals.get(day(-i))) streak++;
    else if (i > 0) break;
  }
  let week = 0;
  for (let i = 0; i < 7; i++) week += totals.get(day(-i)) ?? 0;

  res.json({
    byDay,
    bySubject,
    byStatus,
    today: totals.get(day(0)) ?? 0,
    week,
    streak,
  });
});
