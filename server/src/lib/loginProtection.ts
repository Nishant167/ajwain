import { db } from '../db.js';
import { logger } from './logger.js';

/*
  Brute-force protection for /auth/login, keyed by (email, ip) so a single
  attacker can't lock a real user out by hammering their address, while
  repeated guesses against one account from anywhere still get slowed down.

  Backed by SQLite (not memory) so it survives restarts and works correctly
  even if the process is ever run with more than one worker.
*/

db.exec(`
  CREATE TABLE IF NOT EXISTS login_attempts (
    key          TEXT PRIMARY KEY,
    fail_count   INTEGER NOT NULL DEFAULT 0,
    locked_until TEXT,
    last_attempt TEXT NOT NULL
  );
`);

const MAX_FAILURES_BEFORE_LOCKOUT = 5;
const BASE_DELAY_MS = 500;
const MAX_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

function keyFor(email: string, ip: string) {
  return `${email.toLowerCase()}::${ip}`;
}

type AttemptRow = { key: string; fail_count: number; locked_until: string | null; last_attempt: string };

/** Returns how long (ms) the caller must wait before this login attempt is allowed. */
export function checkLoginAllowed(email: string, ip: string): { allowed: true } | { allowed: false; retryAfterMs: number } {
  const row = db.prepare('SELECT * FROM login_attempts WHERE key = ?').get(keyFor(email, ip)) as
    | AttemptRow
    | undefined;
  if (!row) return { allowed: true };

  if (row.locked_until) {
    const remaining = new Date(row.locked_until).getTime() - Date.now();
    if (remaining > 0) return { allowed: false, retryAfterMs: remaining };
  }
  return { allowed: true };
}

/** Call after a failed login. Escalates delay/lockout the more failures accumulate. */
export function recordLoginFailure(email: string, ip: string) {
  const key = keyFor(email, ip);
  const now = new Date();
  const row = db.prepare('SELECT * FROM login_attempts WHERE key = ?').get(key) as AttemptRow | undefined;
  const failCount = (row?.fail_count ?? 0) + 1;

  let lockedUntil: string | null = null;
  if (failCount >= MAX_FAILURES_BEFORE_LOCKOUT) {
    // Exponential backoff beyond the threshold, capped at MAX_LOCKOUT_MS.
    const extra = failCount - MAX_FAILURES_BEFORE_LOCKOUT;
    const durationMs = Math.min(BASE_DELAY_MS * 2 ** extra, MAX_LOCKOUT_MS);
    lockedUntil = new Date(now.getTime() + durationMs).toISOString();
    logger.warn({ email, ip, failCount }, 'login lockout triggered after repeated failures');
  } else {
    logger.info({ email, ip, failCount }, 'failed login attempt');
  }

  db.prepare(
    `INSERT INTO login_attempts (key, fail_count, locked_until, last_attempt) VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET fail_count = ?, locked_until = ?, last_attempt = ?`
  ).run(key, failCount, lockedUntil, now.toISOString(), failCount, lockedUntil, now.toISOString());
}

/** Call after a successful login to clear the counter for this email/IP pair. */
export function recordLoginSuccess(email: string, ip: string) {
  db.prepare('DELETE FROM login_attempts WHERE key = ?').run(keyFor(email, ip));
}
