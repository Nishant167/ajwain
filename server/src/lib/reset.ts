import { db } from '../db.js';

/*
  "Reset my data" — clears everything a user has created, but keeps their
  account (so they don't get logged out) and their preferences in `settings`
  (theme, focus length, etc — those are a device/account preference, not
  "data" in the sense this reset is about).

  Doesn't recreate any groups afterward — new and reset accounts both start
  genuinely empty; the frontend's onboarding flow is what walks someone
  through creating their own first group, not seeded data.

  issues -> subtasks, reviews, review_logs all cascade via the existing
  ON DELETE CASCADE foreign keys, so only the top-level tables need an
  explicit delete here.
*/
export function resetUserData(userId: string) {
  const run = db.transaction(() => {
    db.prepare('DELETE FROM issues WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM worklog WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM subjects WHERE user_id = ?').run(userId);
    db.prepare('DELETE FROM key_counters WHERE user_id = ?').run(userId);
  });
  run();
}
