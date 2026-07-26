import { createEmptyCard, State } from 'ts-fsrs';
import { db } from '../db.js';
import { nextKey } from './domain.js';

function dayOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

type SeedIssue = {
  title: string;
  description?: string;
  subject: string;
  type: string;
  status: string;
  priority: string;
  due: number;
  estimate: number;
  sprint?: boolean;
  subtasks: [string, boolean][];
};

const STARTER: SeedIssue[] = [
  {
    title: 'Revise Calculus Chapter 3 — derivatives',
    description:
      'Chain rule, implicit differentiation and related rates. Work the examples before attempting problem set B.',
    subject: 'math', type: 'topic', status: 'inprogress', priority: 'high',
    due: 0, estimate: 4,
    subtasks: [['Read chapter summary', true], ['Work through examples', true], ['Practice set A', false], ['Practice set B', false], ['Self-quiz', false]],
  },
  {
    title: 'Chemistry lab report — titration',
    description: 'Results table is done. Error analysis and conclusion still outstanding.',
    subject: 'science', type: 'assignment', status: 'inprogress', priority: 'highest',
    due: 0, estimate: 3,
    subtasks: [['Results table', true], ['Error analysis', false], ['Conclusion', false]],
  },
  {
    title: 'History essay draft — Cold War origins',
    description: 'Full draft complete. Needs a proofread and stronger topic sentences in paragraphs 3 and 4.',
    subject: 'history', type: 'assignment', status: 'inreview', priority: 'high',
    due: 1, estimate: 5,
    subtasks: [['Outline', true], ['Body paragraphs', true], ['Proofread', false]],
  },
  {
    title: 'Vocabulary quiz — sets 11 and 12',
    subject: 'literature', type: 'exam', status: 'todo', priority: 'medium',
    due: 1, estimate: 2,
    subtasks: [['Set 11 flashcards', false], ['Set 12 flashcards', false]],
  },
  {
    title: 'Vector spaces — intro lecture',
    subject: 'math', type: 'reading', status: 'todo', priority: 'medium',
    due: 4, estimate: 3,
    subtasks: [['Watch lecture', false], ['Summarise notes', false], ['Problems 1–10', false]],
  },
  {
    title: 'Organic reaction mechanisms review',
    subject: 'science', type: 'topic', status: 'todo', priority: 'high',
    due: 3, estimate: 4,
    subtasks: [['Mechanism flashcards', false], ['Past paper questions', false]],
  },
  {
    title: 'Symbolism in The Great Gatsby',
    subject: 'literature', type: 'assignment', status: 'inreview', priority: 'low',
    due: 5, estimate: 4,
    subtasks: [['Thesis statement', true], ['Gather evidence', true], ['Final edit', false]],
  },
  {
    title: 'Trigonometric identities',
    subject: 'math', type: 'topic', status: 'done', priority: 'medium',
    due: -3, estimate: 3,
    subtasks: [['Learn identities', true], ['Practice problems', true], ['Timed test', true]],
  },
  {
    title: 'Thermodynamics — laws 0 through 3',
    description: 'Mastered earlier this term; kept fresh through spaced review.',
    subject: 'science', type: 'topic', status: 'done', priority: 'medium',
    due: -5, estimate: 4,
    subtasks: [['Lecture notes', true], ['Problem set', true], ['Past paper', true]],
  },
  {
    title: 'French Revolution — causes',
    subject: 'history', type: 'reading', status: 'todo', priority: 'low',
    due: 9, estimate: 3, sprint: false,
    subtasks: [['Textbook ch. 4', false], ['Timeline notes', false]],
  },
  {
    title: 'Statistics — hypothesis testing',
    subject: 'math', type: 'topic', status: 'todo', priority: 'high',
    due: 14, estimate: 5, sprint: false,
    subtasks: [['t-tests', false], ['Chi-squared', false], ['Practice paper', false]],
  },
  {
    title: 'Mock exam — full syllabus',
    subject: 'science', type: 'exam', status: 'todo', priority: 'highest',
    due: 18, estimate: 6, sprint: false,
    subtasks: [['Paper 1', false], ['Paper 2', false], ['Review mistakes', false]],
  },
];

/** Gives a new account a believable starting project and a few weeks of history. */
export function seedUser(userId: string) {
  const now = new Date().toISOString();
  const insertIssue = db.prepare(
    `INSERT INTO issues
      (id, user_id, key, title, description, subject, type, status, priority,
       due_date, estimate_h, in_sprint, position, created_at, updated_at)
     VALUES (@id, @user_id, @key, @title, @description, @subject, @type, @status, @priority,
       @due_date, @estimate_h, @in_sprint, @position, @created_at, @updated_at)`
  );
  const insertSub = db.prepare(
    'INSERT INTO subtasks (id, issue_id, title, done, position) VALUES (?, ?, ?, ?, ?)'
  );
  const insertLog = db.prepare(
    'INSERT INTO worklog (id, user_id, issue_id, subject, minutes, logged_on, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  const insertReview = db.prepare(
    `INSERT INTO reviews
       (id, user_id, issue_id, card, due_date, state, reps, lapses, last_review, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const seededDone: { id: string; due: number }[] = [];

  const run = db.transaction(() => {
    STARTER.forEach((s, index) => {
      const id = crypto.randomUUID();
      insertIssue.run({
        id,
        user_id: userId,
        key: nextKey(userId, s.subject),
        title: s.title,
        description: s.description ?? '',
        subject: s.subject,
        type: s.type,
        status: s.status,
        priority: s.priority,
        due_date: dayOffset(s.due),
        estimate_h: s.estimate,
        in_sprint: s.sprint === false ? 0 : 1,
        position: index,
        created_at: now,
        updated_at: now,
      });
      s.subtasks.forEach(([title, done], i) => {
        insertSub.run(crypto.randomUUID(), id, title, done ? 1 : 0, i);
      });

      // Mastered starters enter the review cycle. Stagger the due dates — one due
      // today, one in a few days — so "Due for review" is populated on day one.
      if (s.status === 'done') {
        seededDone.push({ id, due: seededDone.length === 0 ? 0 : 3 });
      }
    });

    // Give each mastered starter a review card, due on the staggered date above.
    seededDone.forEach(({ id, due }) => {
      const card = createEmptyCard(new Date());
      insertReview.run(
        crypto.randomUUID(), userId, id,
        JSON.stringify({ ...card, due: dayOffset(due) }),
        dayOffset(due), State[card.state], card.reps, card.lapses, null, now, now
      );
    });

    // Deterministic pseudo-history so Reports has something to show on day one.
    const subjects = ['math', 'science', 'history', 'literature'];
    let seed = 11;
    const rand = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    for (let d = 27; d >= 1; d--) {
      const v = rand();
      if (v < 0.2) continue;
      const blocks = v < 0.55 ? 1 : v < 0.85 ? 2 : 3;
      for (let b = 0; b < blocks; b++) {
        insertLog.run(
          crypto.randomUUID(), userId, null,
          subjects[Math.floor(rand() * subjects.length)],
          25, dayOffset(-d), now
        );
      }
    }
  });

  run();
}
