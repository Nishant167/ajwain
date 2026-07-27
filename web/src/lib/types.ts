// A "subject" is a user-defined group of issues. Unlike the fixed four-item
// list this app started with, people can add, rename, recolor and remove
// their own, so this is just the group's id (a slug) rather than a closed
// set of literal values.
export type Subject = string;

export type SubjectGroup = {
  id: string;
  name: string;
  color: string;
  keyPrefix: string;
  position: number;
};

export type IssueType = 'topic' | 'assignment' | 'exam' | 'reading';
export type Status = 'todo' | 'inprogress' | 'inreview' | 'done';
export type Priority = 'highest' | 'high' | 'medium' | 'low';
export type Ambient = 'off' | 'rain' | 'brown' | 'white';

export type Subtask = { id: string; title: string; done: boolean };

export type Issue = {
  id: string;
  key: string;
  title: string;
  description: string;
  subject: Subject;
  type: IssueType;
  status: Status;
  priority: Priority;
  dueDate: string | null;
  estimateH: number;
  inSprint: boolean;
  position: number;
  loggedMinutes: number;
  subtasks: Subtask[];
  createdAt: string;
  updatedAt: string;
};

export type IssueDraft = {
  title: string;
  description?: string;
  subject: Subject;
  type: IssueType;
  status?: Status;
  priority?: Priority;
  dueDate?: string | null;
  estimateH?: number;
  inSprint?: boolean;
  subtasks?: { title: string; done?: boolean }[];
};

export type Mood = 'neutral' | 'calm' | 'focused' | 'bright' | 'gentle';

export type Settings = {
  focusMin: number;
  breakMin: number;
  theme: 'light' | 'dark';
  ambient: Ambient;
  chime: boolean;
  mood: Mood;
  boardName: string;
};

export type User = { id: string; email: string; name: string };

export type WorklogEntry = {
  id: string;
  issueId: string | null;
  issueKey: string | null;
  issueTitle: string | null;
  subject: Subject;
  minutes: number;
  loggedOn: string;
};

export type ReviewCard = {
  issueId: string;
  issueKey: string;
  issueTitle: string;
  subject: Subject;
  dueDate: string;
  state: string;
  reps: number;
  lapses: number;
  lastReview: string | null;
};

export type ReviewQueue = { due: ReviewCard[]; upcoming: ReviewCard[]; dueCount: number };
export type ReviewPreview = { again: number; hard: number; good: number; easy: number };

export type Summary = {
  byDay: { date: string; minutes: number }[];
  bySubject: { subject: Subject; minutes: number }[];
  byStatus: { status: Status; count: number }[];
  today: number;
  week: number;
  streak: number;
};

export type BriefingPriority = {
  id: string;
  key: string;
  title: string;
  subject: Subject;
  priority: Priority;
  dueDate: string | null;
  reason: string;
};

export type Briefing = {
  date: string;
  priorities: BriefingPriority[];
  pendingCount: number;
  dueSoonCount: number;
  overdue: { id: string; key: string; title: string; subject: Subject; dueDate: string; daysOverdue: number }[];
  reviewsDueToday: number;
  reviewsNext7: number;
  estimatedMinutesNeeded: number;
  focusRecommendation: { issueId: string; issueKey: string; issueTitle: string; minutes: number } | null;
  weekMinutes: number;
  weeklyGoalMinutes: number;
  weeklyProgressPct: number;
  streak: number;
  neglectedSubject: { subject: Subject; days: number } | null;
  summaryText: string;
  motivationalText: string;
};

export type ScoreBreakdown = {
  consistency: number;
  completion: number;
  focus: number;
  reviews: number;
  deadlines: number;
};

export type ProductivityScore = {
  score: number;
  breakdown: ScoreBreakdown;
  trend: { date: string; score: number }[];
  hasEnoughData: boolean;
};
