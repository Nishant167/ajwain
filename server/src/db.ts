import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Resolved relative to this file (server/dist/db.js -> server/data/ajwa-in.db)
// rather than process.cwd(), so it lands in the same place no matter what
// directory the start command happens to be invoked from.
const __dirname = dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH ?? resolve(__dirname, '../data/ajwa-in.db');

mkdirSync(dirname(DB_PATH), { recursive: true });

export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
// better-sqlite3 is synchronous, so a "busy" error only happens if another
// process/connection holds the write lock at the exact moment we write. WAL
// mode already lets reads proceed during a write; this timeout makes a
// concurrent writer retry for up to 5s instead of throwing SQLITE_BUSY.
db.pragma('busy_timeout = 5000');
// NORMAL is safe (not just fast) under WAL: a crash can lose the last commit
// but never corrupts the database, and durability is restored by fsync-ing
// on every WAL checkpoint. FULL is unnecessary IO for a single-writer app.
db.pragma('synchronous = NORMAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id          TEXT PRIMARY KEY,
    email       TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    password    TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    user_id     TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    focus_min   INTEGER NOT NULL DEFAULT 25,
    break_min   INTEGER NOT NULL DEFAULT 5,
    theme       TEXT    NOT NULL DEFAULT 'light',
    ambient     TEXT    NOT NULL DEFAULT 'off',
    chime       INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS issues (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key         TEXT NOT NULL,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    subject     TEXT NOT NULL,
    type        TEXT NOT NULL,
    status      TEXT NOT NULL,
    priority    TEXT NOT NULL,
    due_date    TEXT,
    estimate_h  REAL NOT NULL DEFAULT 0,
    in_sprint   INTEGER NOT NULL DEFAULT 1,
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_issues_user ON issues(user_id);

  CREATE TABLE IF NOT EXISTS subtasks (
    id          TEXT PRIMARY KEY,
    issue_id    TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    title       TEXT NOT NULL,
    done        INTEGER NOT NULL DEFAULT 0,
    position    INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX IF NOT EXISTS idx_subtasks_issue ON subtasks(issue_id);

  CREATE TABLE IF NOT EXISTS worklog (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issue_id    TEXT REFERENCES issues(id) ON DELETE SET NULL,
    subject     TEXT NOT NULL,
    minutes     INTEGER NOT NULL,
    logged_on   TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_worklog_user ON worklog(user_id, logged_on);

  -- One spaced-repetition card per issue. Holds the serialised FSRS card state
  -- (stability, difficulty, due date, etc.) plus the next review date we sort by.
  CREATE TABLE IF NOT EXISTS reviews (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issue_id    TEXT NOT NULL UNIQUE REFERENCES issues(id) ON DELETE CASCADE,
    card        TEXT NOT NULL,           -- JSON: the FSRS Card
    due_date    TEXT NOT NULL,           -- ISO date of next review (denormalised for querying)
    state       TEXT NOT NULL,           -- New | Learning | Review | Relearning
    reps        INTEGER NOT NULL DEFAULT 0,
    lapses      INTEGER NOT NULL DEFAULT 0,
    last_review TEXT,
    created_at  TEXT NOT NULL,
    updated_at  TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reviews_user_due ON reviews(user_id, due_date);

  -- Append-only history of each grade, useful for later parameter optimisation.
  CREATE TABLE IF NOT EXISTS review_logs (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    issue_id    TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL,        -- 1 Again · 2 Hard · 3 Good · 4 Easy
    log         TEXT NOT NULL,           -- JSON: the FSRS ReviewLog
    reviewed_on TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_review_logs_user ON review_logs(user_id, reviewed_on);

  CREATE TABLE IF NOT EXISTS key_counters (
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject     TEXT NOT NULL,
    value       INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, subject)
  );

  -- User-defined groups (Jira calls these "projects"). Every issue belongs to
  -- one. Unlike the old hardcoded list, people can rename, recolor, reorder,
  -- add and retire their own. "id" is a slug that only needs to be unique
  -- within a user's own rows, not globally, so it doubles as the value stored
  -- on issues.subject.
  CREATE TABLE IF NOT EXISTS subjects (
    id          TEXT NOT NULL,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    key_prefix  TEXT NOT NULL,
    color       TEXT NOT NULL DEFAULT '#5e4db2',
    position    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT NOT NULL,
    PRIMARY KEY (user_id, id)
  );
`);

/**
 * Backfill: give any pre-existing account (from before user-defined groups
 * existed) the four groups it was implicitly using, under the same slugs it
 * already has issues filed against, so nothing gets orphaned. Brand-new
 * accounts get the same starting set via ensureDefaultSubjects() at signup.
 */
function migrateLegacySubjects() {
  const users = db.prepare('SELECT id FROM users').all() as { id: string }[];
  if (users.length === 0) return;
  const hasAny = db.prepare('SELECT 1 FROM subjects WHERE user_id = ? LIMIT 1');
  const insert = db.prepare(
    `INSERT OR IGNORE INTO subjects (id, user_id, name, key_prefix, color, position, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const defaults = [
    { id: 'math', name: 'Math', keyPrefix: 'MATH', color: '#5e4db2' },
    { id: 'science', name: 'Science', keyPrefix: 'SCI', color: '#1d7088' },
    { id: 'history', name: 'History', keyPrefix: 'HIST', color: '#9e4770' },
    { id: 'literature', name: 'Literature', keyPrefix: 'LIT', color: '#97643c' },
  ];
  const now = new Date().toISOString();
  const run = db.transaction(() => {
    for (const u of users) {
      if (hasAny.get(u.id)) continue;
      defaults.forEach((d, i) => insert.run(d.id, u.id, d.name, d.keyPrefix, d.color, i, now));
    }
  });
  run();
}

migrateLegacySubjects();
