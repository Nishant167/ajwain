import { db } from '../db.js';
import { listSubjects } from './domain.js';
import { listReviews } from './reviews.js';
import { readSettings } from './settingsStore.js';

/*
  Two rule-based features live here, both computed entirely from data ajwa-in
  already has (issues, worklog, reviews, settings) — no LLM call, no external
  API, nothing sent off the server. That's a deliberate choice: none of this
  needs natural-language generation to be useful, and heuristics are cheap,
  fast, and don't depend on an API key.

  Productivity Score
  -------------------
  A 0-100 composite of five sub-scores (consistency, on-time completion,
  focus time, review health, deadline risk). See computeScoreAsOf() for the
  exact weights and reasoning.

  A known limitation, called out here once rather than at every call site:
  the score can be recomputed "as of" any past day to build a trend line,
  because worklog rows are timestamped per day. Issue status isn't kept as
  a history, though — we only know an issue's CURRENT status and when it was
  LAST touched (updated_at). So "was this issue done as of day D" is
  approximated as (status is currently done AND updated_at's date <= D).
  That's wrong only if an issue was un-mastered and re-mastered since — rare
  enough to accept. The review sub-score isn't time-travelled at all (FSRS
  due-dates change on every grade and aren't kept as history either), so it's
  held constant across the trend at its current value. Good enough for a
  directional trend line; not a source of truth for any single past day.

  AI Daily Briefing
  -----------------
  buildBriefing() answers "what should I do today and how am I doing",
  using the same underlying data plus a small rule-based cascade for the two
  bits of free text (summaryText, motivationalText) so the numbers read as a
  sentence instead of a stat block.
*/

const dateOnly = (d: Date): string => d.toISOString().slice(0, 10);
const todayStr = (): string => dateOnly(new Date());

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return dateOnly(d);
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function fmtMinutes(minutes: number): string {
  if (!minutes) return '0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

type IssueLite = {
  id: string;
  key: string;
  title: string;
  subject: string;
  status: string;
  priority: string;
  due_date: string | null;
  estimate_h: number;
  in_sprint: number;
  updated_at: string;
  logged: number;
};

function loadIssues(userId: string): IssueLite[] {
  return db
    .prepare(
      `SELECT i.id, i.key, i.title, i.subject, i.status, i.priority, i.due_date,
              i.estimate_h, i.in_sprint, i.updated_at,
              COALESCE(
                (SELECT SUM(minutes) FROM worklog w WHERE w.issue_id = i.id AND w.user_id = i.user_id),
                0
              ) AS logged
       FROM issues i WHERE i.user_id = ?`
    )
    .all(userId) as IssueLite[];
}

function minutesInWindow(userId: string, fromDate: string, toDate: string): number {
  const row = db
    .prepare(
      `SELECT COALESCE(SUM(minutes), 0) AS m FROM worklog
       WHERE user_id = ? AND logged_on BETWEEN ? AND ?`
    )
    .get(userId, fromDate, toDate) as { m: number };
  return row.m;
}

function activeDaysInWindow(userId: string, fromDate: string, toDate: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(DISTINCT logged_on) AS c FROM worklog
       WHERE user_id = ? AND logged_on BETWEEN ? AND ? AND minutes > 0`
    )
    .get(userId, fromDate, toDate) as { c: number };
  return row.c;
}

function computeStreak(userId: string): number {
  const today = todayStr();
  const rows = db
    .prepare(`SELECT DISTINCT logged_on FROM worklog WHERE user_id = ? AND logged_on >= ?`)
    .all(userId, addDays(today, -400)) as { logged_on: string }[];
  const days = new Set(rows.map((r) => r.logged_on));
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    if (days.has(addDays(today, -i))) streak++;
    else if (i > 0) break;
  }
  return streak;
}

/** Approximation of "was this issue done as of date D" — see module comment. */
function wasDoneAsOf(issue: IssueLite, asOf: string): boolean {
  return issue.status === 'done' && issue.updated_at.slice(0, 10) <= asOf;
}

export type ScoreBreakdown = {
  consistency: number;
  completion: number;
  focus: number;
  reviews: number;
  deadlines: number;
};

/**
 * Composite 0-100 score "as of" a given date. Weights: consistency 25,
 * completion 25, focus 20, reviews 15, deadlines 15 — completion and
 * consistency carry the most weight because they're the steadiest signal of
 * "is the plan actually happening", focus time is the leading indicator,
 * reviews/deadlines are backlog-health checks.
 */
export function computeScoreAsOf(
  userId: string,
  asOf: string,
  ctx: { issues: IssueLite[]; focusMin: number; reviewRatio: number }
): { score: number; breakdown: ScoreBreakdown } {
  const consistency = Math.round((activeDaysInWindow(userId, addDays(asOf, -13), asOf) / 14) * 100);

  const weekMinutes = minutesInWindow(userId, addDays(asOf, -6), asOf);
  const focusTarget = Math.max(60, ctx.focusMin * 2); // "two focus blocks a day" read as a strong day
  const focus = clamp(Math.round((weekMinutes / 7 / focusTarget) * 100), 0, 100);

  const due = ctx.issues.filter((i) => i.due_date && i.due_date <= asOf);
  let onTime = 0;
  let stillOverdue = 0;
  for (const i of due) {
    const done = wasDoneAsOf(i, asOf);
    if (done && i.updated_at.slice(0, 10) <= i.due_date!) onTime++;
    if (!done) stillOverdue++;
  }
  // No due-dated issues in the past yet? Neutral, not zero — there's nothing to judge.
  const completion = due.length ? Math.round((onTime / due.length) * 100) : 75;

  const deadlines = clamp(100 - stillOverdue * 20, 0, 100);

  // Not time-travelled — see module comment.
  const reviews = clamp(Math.round(100 - ctx.reviewRatio * 70), 15, 100);

  const score = clamp(
    Math.round(consistency * 0.25 + completion * 0.25 + focus * 0.2 + reviews * 0.15 + deadlines * 0.15),
    0,
    100
  );

  return { score, breakdown: { consistency, completion, focus, reviews, deadlines } };
}

export type ProductivityScoreResponse = {
  score: number;
  breakdown: ScoreBreakdown;
  trend: { date: string; score: number }[];
  hasEnoughData: boolean;
};

export function getProductivityScore(userId: string): ProductivityScoreResponse {
  const issues = loadIssues(userId);
  const settings = readSettings(userId);
  const { due, upcoming } = listReviews(userId);
  const totalCards = due.length + upcoming.length;
  const reviewRatio = totalCards ? due.length / totalCards : 0;
  const ctx = { issues, focusMin: settings.focusMin, reviewRatio };

  const today = todayStr();
  const trend: { date: string; score: number }[] = [];
  let todayResult = computeScoreAsOf(userId, today, ctx);
  for (let i = 13; i >= 0; i--) {
    const asOf = addDays(today, -i);
    const result = computeScoreAsOf(userId, asOf, ctx);
    trend.push({ date: asOf, score: result.score });
    if (asOf === today) todayResult = result;
  }

  // A brand-new (or just-reset) account has no issues and no logged minutes
  // at all — every sub-score is a neutral placeholder rather than something
  // actually measured yet. Showing "49" with a confident-looking breakdown
  // in that state reads as fake/static data, which is exactly what this
  // account is supposed to not have. Flag it so the frontend can say
  // "not enough data yet" instead of a number with nothing behind it.
  const hasAnyWorklog = !!db.prepare('SELECT 1 FROM worklog WHERE user_id = ? LIMIT 1').get(userId);
  const hasEnoughData = issues.length > 0 || hasAnyWorklog;

  return { score: todayResult.score, breakdown: todayResult.breakdown, trend, hasEnoughData };
}

const PRIORITY_RANK: Record<string, number> = { highest: 0, high: 1, medium: 2, low: 3 };

function priorityReason(issue: IssueLite, today: string): string {
  if (issue.due_date && issue.due_date < today) return 'overdue';
  if (issue.due_date === today) return 'due today';
  if (issue.priority === 'highest' || issue.priority === 'high') return 'high priority';
  return 'next up';
}

function recommendedMinutes(issue: IssueLite, focusMin: number): number {
  if (issue.estimate_h <= 0) return focusMin;
  const remainingMinutes = Math.round(issue.estimate_h * 60 - issue.logged);
  if (remainingMinutes <= 0) return focusMin;
  return clamp(remainingMinutes, 15, 90);
}

/** Subject with open work that hasn't seen a worklog entry in 4+ days. */
function findNeglectedSubject(
  userId: string,
  issues: IssueLite[]
): { subject: string; days: number } | null {
  const today = todayStr();
  const lastLoggedRows = db
    .prepare(`SELECT subject, MAX(logged_on) AS last FROM worklog WHERE user_id = ? GROUP BY subject`)
    .all(userId) as { subject: string; last: string }[];
  const lastLogged = new Map(lastLoggedRows.map((r) => [r.subject, r.last]));

  const openSubjects = new Set(issues.filter((i) => i.status !== 'done').map((i) => i.subject));

  let worst: { subject: string; days: number } | null = null;
  for (const subject of openSubjects) {
    const last = lastLogged.get(subject);
    const days = last
      ? Math.round((Date.parse(today) - Date.parse(last)) / 86_400_000)
      : 999; // never logged at all
    if (days >= 4 && (!worst || days > worst.days)) worst = { subject, days };
  }
  return worst;
}

function buildSummaryText(p: {
  pendingCount: number;
  overdueCount: number;
  reviewsDueToday: number;
  weekMinutes: number;
  weeklyProgressPct: number;
}): string {
  const parts: string[] = [];
  if (p.overdueCount > 0) {
    parts.push(`${p.overdueCount} ${p.overdueCount === 1 ? 'task' : 'tasks'} overdue`);
  }
  if (p.reviewsDueToday > 0) {
    parts.push(`${p.reviewsDueToday} ${p.reviewsDueToday === 1 ? 'review' : 'reviews'} due today`);
  }
  parts.push(`${p.pendingCount} open ${p.pendingCount === 1 ? 'task' : 'tasks'}`);
  parts.push(`${fmtMinutes(p.weekMinutes)} logged this week (${p.weeklyProgressPct}% of your usual pace)`);
  return parts.join(' \u00b7 ');
}

function buildMotivationalText(p: {
  weeklyProgressPct: number;
  streak: number;
  overdueCount: number;
  reviewsDueToday: number;
  topPriorityTitle?: string;
  neglectedSubjectName?: string;
  neglectedDays?: number;
}): string {
  if (p.overdueCount >= 3) {
    return `${p.overdueCount} tasks have slipped past their due date. Clearing just the oldest one usually resets the whole week.`;
  }
  if (p.neglectedSubjectName && p.neglectedDays) {
    return `${p.neglectedSubjectName} hasn't seen a focus block in ${p.neglectedDays} days. A short session today keeps it from piling up.`;
  }
  if (p.weeklyProgressPct >= 100) {
    return `You've already matched your usual weekly pace. Anything from here is ahead of schedule.`;
  }
  if (p.streak >= 3) {
    return `${p.streak}-day streak going. A short session today keeps it alive.`;
  }
  if (p.reviewsDueToday >= 5) {
    return `${p.reviewsDueToday} reviews are due today \u2014 a quick pass through them protects what you've already learned.`;
  }
  if (p.overdueCount > 0) {
    return `${p.overdueCount} ${p.overdueCount === 1 ? 'task is' : 'tasks are'} overdue. Starting with ${
      p.topPriorityTitle ?? 'the oldest one'
    } is the fastest way back on track.`;
  }
  if (p.weeklyProgressPct >= 50) {
    return `You're at ${p.weeklyProgressPct}% of your usual weekly pace \u2014 one more focused session puts you ahead.`;
  }
  return `A light week so far. Picking one task and starting a focus block is the easiest way in.`;
}

export type Briefing = {
  date: string;
  priorities: {
    id: string;
    key: string;
    title: string;
    subject: string;
    priority: string;
    dueDate: string | null;
    reason: string;
  }[];
  pendingCount: number;
  dueSoonCount: number;
  overdue: { id: string; key: string; title: string; subject: string; dueDate: string; daysOverdue: number }[];
  reviewsDueToday: number;
  reviewsNext7: number;
  estimatedMinutesNeeded: number;
  focusRecommendation: { issueId: string; issueKey: string; issueTitle: string; minutes: number } | null;
  weekMinutes: number;
  weeklyGoalMinutes: number;
  weeklyProgressPct: number;
  streak: number;
  neglectedSubject: { subject: string; days: number } | null;
  summaryText: string;
  motivationalText: string;
};

export function buildBriefing(userId: string): Briefing {
  const today = todayStr();
  const settings = readSettings(userId);
  const issues = loadIssues(userId);
  const open = issues.filter((i) => i.status !== 'done');

  const overdue = open
    .filter((i): i is IssueLite & { due_date: string } => !!i.due_date && i.due_date < today)
    .sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
    .map((i) => ({
      id: i.id,
      key: i.key,
      title: i.title,
      subject: i.subject,
      dueDate: i.due_date,
      daysOverdue: Math.round((Date.parse(today) - Date.parse(i.due_date)) / 86_400_000),
    }));

  const dueSoonCount = open.filter(
    (i) => i.due_date && i.due_date >= today && i.due_date <= addDays(today, 6)
  ).length;

  const priorities = open
    .filter((i) => i.in_sprint)
    .slice()
    .sort((a, b) => {
      const aOverdue = a.due_date && a.due_date < today ? 0 : 1;
      const bOverdue = b.due_date && b.due_date < today ? 0 : 1;
      if (aOverdue !== bOverdue) return aOverdue - bOverdue;
      const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      if (rankDiff !== 0) return rankDiff;
      const ad = a.due_date ?? '9999-12-31';
      const bd = b.due_date ?? '9999-12-31';
      return ad < bd ? -1 : ad > bd ? 1 : 0;
    })
    .slice(0, 5)
    .map((i) => ({
      id: i.id,
      key: i.key,
      title: i.title,
      subject: i.subject,
      priority: i.priority,
      dueDate: i.due_date,
      reason: priorityReason(i, today),
    }));

  const { due: reviewsDue, upcoming: reviewsUpcoming } = listReviews(userId);
  const reviewsDueToday = reviewsDue.length;
  const reviewsNext7 = reviewsUpcoming.filter((r) => r.dueDate <= addDays(today, 6)).length;

  const soon3 = open.filter((i) => i.due_date && i.due_date <= addDays(today, 2));
  const estimatedMinutesNeeded = soon3.reduce(
    (sum, i) => sum + Math.max(0, Math.round(i.estimate_h * 60) - i.logged),
    0
  );

  const weekMinutes = minutesInWindow(userId, addDays(today, -6), today);
  const weeklyGoalMinutes = Math.max(150, settings.focusMin * 10);
  const weeklyProgressPct = Math.round((weekMinutes / weeklyGoalMinutes) * 100);
  const streak = computeStreak(userId);

  const topPriority = priorities[0];
  const topIssue = topPriority ? open.find((i) => i.id === topPriority.id) : undefined;
  const focusRecommendation = topIssue
    ? {
        issueId: topIssue.id,
        issueKey: topIssue.key,
        issueTitle: topIssue.title,
        minutes: recommendedMinutes(topIssue, settings.focusMin),
      }
    : null;

  const neglected = findNeglectedSubject(userId, issues);
  const subjectName = neglected
    ? listSubjects(userId).find((s) => s.id === neglected.subject)?.name
    : undefined;

  const summaryText = buildSummaryText({
    pendingCount: open.length,
    overdueCount: overdue.length,
    reviewsDueToday,
    weekMinutes,
    weeklyProgressPct,
  });

  const motivationalText = buildMotivationalText({
    weeklyProgressPct,
    streak,
    overdueCount: overdue.length,
    reviewsDueToday,
    topPriorityTitle: topPriority?.title,
    neglectedSubjectName: subjectName,
    neglectedDays: neglected?.days,
  });

  return {
    date: today,
    priorities,
    pendingCount: open.length,
    dueSoonCount,
    overdue,
    reviewsDueToday,
    reviewsNext7,
    estimatedMinutesNeeded,
    focusRecommendation,
    weekMinutes,
    weeklyGoalMinutes,
    weeklyProgressPct,
    streak,
    neglectedSubject: neglected,
    summaryText,
    motivationalText,
  };
}
