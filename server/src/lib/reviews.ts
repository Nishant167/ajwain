import {
  createEmptyCard,
  fsrs,
  Rating,
  State,
  type Card,
  type FSRSParameters,
  type Grade,
} from 'ts-fsrs';
import { db } from '../db.js';

/*
  Spaced repetition, powered by FSRS (github.com/open-spaced-repetition/ts-fsrs).
  Runs entirely inside this server — no network, no accounts, no external calls.
  A "review card" is created the first time an issue reaches Mastered; grading it
  moves the next due date out (or back, if recall was poor) using the FSRS model.
*/

// request_retention 0.9 = aim to recall ~90% of the time; the standard default.
// enable_short_term:false keeps scheduling at day granularity — a study topic is
// reviewed on a future day, not re-drilled minutes later like a flashcard.
const PARAMS: Partial<FSRSParameters> = {
  request_retention: 0.9,
  enable_fuzz: true,
  enable_short_term: false,
};
const scheduler = fsrs(PARAMS);

const nowISO = () => new Date().toISOString();
const dateOnly = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

type ReviewRow = {
  id: string;
  issue_id: string;
  card: string;
  due_date: string;
  state: string;
  reps: number;
  lapses: number;
  last_review: string | null;
  updated_at: string;
};

function rowToCard(row: ReviewRow): Card {
  const parsed = JSON.parse(row.card);
  // Dates round-trip as strings through JSON; FSRS wants Date objects back.
  return {
    ...parsed,
    due: new Date(parsed.due),
    last_review: parsed.last_review ? new Date(parsed.last_review) : undefined,
  } as Card;
}

/** Create a review card for an issue if it doesn't have one yet (idempotent). */
export function ensureCard(userId: string, issueId: string) {
  const existing = db
    .prepare('SELECT id FROM reviews WHERE issue_id = ? AND user_id = ?')
    .get(issueId, userId);
  if (existing) return;

  const card = createEmptyCard(new Date());
  const now = nowISO();
  db.prepare(
    `INSERT INTO reviews
       (id, user_id, issue_id, card, due_date, state, reps, lapses, last_review, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(), userId, issueId,
    JSON.stringify(card), dateOnly(card.due), State[card.state],
    card.reps, card.lapses, null, now, now
  );
}

/** Remove a review card, e.g. when an issue drops out of Mastered. */
export function removeCard(userId: string, issueId: string) {
  db.prepare('DELETE FROM reviews WHERE issue_id = ? AND user_id = ?').run(issueId, userId);
}

/** Apply a grade (1–4) to an issue's card and persist the new schedule. */
export function gradeCard(userId: string, issueId: string, rating: Grade) {
  const row = db
    .prepare('SELECT * FROM reviews WHERE issue_id = ? AND user_id = ?')
    .get(issueId, userId) as ReviewRow | undefined;
  if (!row) return null;

  const card = rowToCard(row);
  const now = new Date();
  const { card: next, log } = scheduler.next(card, now, rating);
  const nowStr = nowISO();

  const tx = db.transaction(() => {
    db.prepare(
      `UPDATE reviews SET
         card = ?, due_date = ?, state = ?, reps = ?, lapses = ?, last_review = ?, updated_at = ?
       WHERE issue_id = ? AND user_id = ?`
    ).run(
      JSON.stringify(next), dateOnly(next.due), State[next.state],
      next.reps, next.lapses, nowStr, nowStr, issueId, userId
    );
    db.prepare(
      `INSERT INTO review_logs (id, user_id, issue_id, rating, log, reviewed_on, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(crypto.randomUUID(), userId, issueId, rating, JSON.stringify(log), dateOnly(now), nowStr);
  });
  tx();

  return {
    dueDate: dateOnly(next.due),
    state: State[next.state],
    reps: next.reps,
    lapses: next.lapses,
  };
}

/** Preview the next interval for each rating without committing (for button labels). */
export function previewIntervals(userId: string, issueId: string) {
  const row = db
    .prepare('SELECT * FROM reviews WHERE issue_id = ? AND user_id = ?')
    .get(issueId, userId) as ReviewRow | undefined;
  if (!row) return null;

  const card = rowToCard(row);
  const scheduled = scheduler.repeat(card, new Date());
  const days = (d: Date) => Math.max(0, Math.round((d.getTime() - Date.now()) / 86_400_000));
  return {
    again: days(scheduled[Rating.Again].card.due),
    hard: days(scheduled[Rating.Hard].card.due),
    good: days(scheduled[Rating.Good].card.due),
    easy: days(scheduled[Rating.Easy].card.due),
  };
}

/** All review cards for a user, joined to their issue, split into due / upcoming. */
export function listReviews(userId: string) {
  const today = dateOnly(new Date());
  const rows = db
    .prepare(
      `SELECT r.issue_id AS issueId, r.due_date AS dueDate, r.state, r.reps, r.lapses,
              r.last_review AS lastReview,
              i.key AS issueKey, i.title AS issueTitle, i.subject
       FROM reviews r JOIN issues i ON i.id = r.issue_id
       WHERE r.user_id = ?
       ORDER BY r.due_date ASC`
    )
    .all(userId) as any[];

  return {
    due: rows.filter((r) => r.dueDate <= today),
    upcoming: rows.filter((r) => r.dueDate > today),
    dueCount: rows.filter((r) => r.dueDate <= today).length,
  };
}
