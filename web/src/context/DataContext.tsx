import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, ApiError } from '../lib/api';
import type {
  Issue,
  IssueDraft,
  ReviewQueue,
  Settings,
  Subject,
  SubjectGroup,
  Summary,
  WorklogEntry,
} from '../lib/types';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

type DataValue = {
  issues: Issue[];
  worklog: WorklogEntry[];
  summary: Summary | null;
  reviews: ReviewQueue | null;
  settings: Settings;
  subjects: SubjectGroup[];
  loading: boolean;
  activeIssueId: string | null;
  setActiveIssueId: (id: string | null) => void;
  activeIssue: Issue | null;
  createIssue: (draft: IssueDraft) => Promise<Issue | null>;
  updateIssue: (id: string, patch: Partial<IssueDraft>, quiet?: boolean) => Promise<void>;
  deleteIssue: (id: string) => Promise<void>;
  toggleSubtask: (issue: Issue, index: number) => Promise<void>;
  logWork: (issueId: string | null, minutes: number) => Promise<void>;
  gradeReview: (issueId: string, rating: 1 | 2 | 3 | 4) => Promise<void>;
  saveSettings: (patch: Partial<Settings>) => Promise<void>;
  getSubject: (id: Subject) => SubjectGroup;
  createSubject: (data: { name: string; keyPrefix: string; color: string }) => Promise<SubjectGroup | null>;
  updateSubject: (
    id: Subject,
    patch: Partial<{ name: string; keyPrefix: string; color: string }>
  ) => Promise<void>;
  deleteSubject: (id: Subject) => Promise<boolean>;
  reorderSubjects: (ids: Subject[]) => Promise<void>;
  resetAccount: () => Promise<boolean>;
  refresh: () => Promise<void>;
};

const DEFAULT_SETTINGS: Settings = {
  focusMin: 25,
  breakMin: 5,
  theme: 'light',
  ambient: 'off',
  chime: true,
  mood: 'neutral',
  boardName: 'My board',
};

const DataContext = createContext<DataValue | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { notify } = useToast();

  const [issues, setIssues] = useState<Issue[]>([]);
  const [worklog, setWorklog] = useState<WorklogEntry[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [reviews, setReviews] = useState<ReviewQueue | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [subjects, setSubjects] = useState<SubjectGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeIssueId, setActiveIssueId] = useState<string | null>(null);

  const fail = useCallback(
    (err: unknown) => {
      const message =
        err instanceof ApiError ? err.message : 'Could not reach the server. Check it is running.';
      notify(message, 'error');
    },
    [notify]
  );

  const refresh = useCallback(async () => {
    try {
      const [issueRes, logRes, summaryRes, reviewRes, settingsRes, subjectRes] = await Promise.all([
        api.listIssues(),
        api.listWorklog(),
        api.summary(),
        api.listReviews(),
        api.getSettings(),
        api.listSubjects(),
      ]);
      setIssues(issueRes.issues);
      setWorklog(logRes.worklog);
      setSummary(summaryRes);
      setReviews(reviewRes);
      setSettings(settingsRes.settings);
      setSubjects(subjectRes.subjects);
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  }, [fail]);

  useEffect(() => {
    if (!user) {
      setIssues([]);
      setWorklog([]);
      setSummary(null);
      setReviews(null);
      setSettings(DEFAULT_SETTINGS);
      setSubjects([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    void refresh();
  }, [user, refresh]);

  // Theme lives in settings so it follows the account across devices.
  useEffect(() => {
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.theme]);

  // Same idea for mood — a student picks how they're feeling and the whole
  // app's palette/tone shifts to match, without touching layout or data.
  useEffect(() => {
    document.documentElement.dataset.mood = settings.mood;
  }, [settings.mood]);

  const refreshSummary = useCallback(async () => {
    try {
      const [summaryRes, logRes] = await Promise.all([api.summary(), api.listWorklog()]);
      setSummary(summaryRes);
      setWorklog(logRes.worklog);
    } catch (err) {
      fail(err);
    }
  }, [fail]);

  const createIssue = useCallback(
    async (draft: IssueDraft): Promise<Issue | null> => {
      try {
        const { issue } = await api.createIssue(draft);
        setIssues((prev) => [issue, ...prev]);
        void refreshSummary();
        notify(`${issue.key} created`);
        return issue;
      } catch (err) {
        fail(err);
        return null;
      }
    },
    [fail, notify, refreshSummary]
  );

  const updateIssue = useCallback(
    async (id: string, patch: Partial<IssueDraft>, quiet = false) => {
      const previous = issues;
      // Optimistic: the board should respond instantly to a drag.
      setIssues((prev) =>
        prev.map((i) => (i.id === id ? ({ ...i, ...patch } as Issue) : i))
      );
      try {
        const { issue } = await api.updateIssue(id, patch);
        setIssues((prev) => prev.map((i) => (i.id === id ? issue : i)));
        void refreshSummary();
        if (!quiet) notify(`${issue.key} updated`);
      } catch (err) {
        setIssues(previous);
        fail(err);
      }
    },
    [issues, fail, notify, refreshSummary]
  );

  const deleteIssue = useCallback(
    async (id: string) => {
      const target = issues.find((i) => i.id === id);
      const previous = issues;
      setIssues((prev) => prev.filter((i) => i.id !== id));
      try {
        await api.deleteIssue(id);
        if (activeIssueId === id) setActiveIssueId(null);
        void refreshSummary();
        notify(`${target?.key ?? 'Issue'} deleted`);
      } catch (err) {
        setIssues(previous);
        fail(err);
      }
    },
    [issues, activeIssueId, fail, notify, refreshSummary]
  );

  const toggleSubtask = useCallback(
    async (issue: Issue, index: number) => {
      const subtasks = issue.subtasks.map((s, i) =>
        i === index ? { title: s.title, done: !s.done } : { title: s.title, done: s.done }
      );
      const allDone = subtasks.length > 0 && subtasks.every((s) => s.done);
      const status = allDone
        ? 'done'
        : issue.status === 'done'
          ? 'inreview'
          : issue.status === 'todo'
            ? 'inprogress'
            : issue.status;

      await updateIssue(issue.id, { subtasks, status }, true);
    },
    [updateIssue]
  );

  const logWork = useCallback(
    async (issueId: string | null, minutes: number) => {
      try {
        await api.logWork(issueId, minutes);
        const { issues: fresh } = await api.listIssues();
        setIssues(fresh);
        void refreshSummary();
      } catch (err) {
        fail(err);
      }
    },
    [fail, refreshSummary]
  );

  const gradeReview = useCallback(
    async (issueId: string, rating: 1 | 2 | 3 | 4) => {
      try {
        const { ratingName } = await api.gradeReview(issueId, rating);
        const fresh = await api.listReviews();
        setReviews(fresh);
        notify(`Reviewed \u00b7 ${ratingName}`);
      } catch (err) {
        fail(err);
      }
    },
    [fail, notify]
  );

  const saveSettings = useCallback(
    async (patch: Partial<Settings>) => {
      const previous = settings;
      setSettings((prev) => ({ ...prev, ...patch }));
      try {
        const { settings: saved } = await api.updateSettings(patch);
        setSettings(saved);
      } catch (err) {
        setSettings(previous);
        fail(err);
      }
    },
    [settings, fail]
  );

  const FALLBACK_SUBJECT: SubjectGroup = {
    id: '',
    name: 'Unknown group',
    color: '#8590a2',
    keyPrefix: '?',
    position: 0,
  };

  const getSubject = useCallback(
    (id: Subject): SubjectGroup =>
      subjects.find((s) => s.id === id) ?? { ...FALLBACK_SUBJECT, id },
    [subjects]
  );

  const createSubject = useCallback(
    async (data: { name: string; keyPrefix: string; color: string }): Promise<SubjectGroup | null> => {
      try {
        const { subject } = await api.createSubject(data);
        setSubjects((prev) => [...prev, subject]);
        notify(`${subject.name} added`);
        return subject;
      } catch (err) {
        fail(err);
        return null;
      }
    },
    [fail, notify]
  );

  const updateSubject = useCallback(
    async (id: Subject, patch: Partial<{ name: string; keyPrefix: string; color: string }>) => {
      const previous = subjects;
      setSubjects((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
      try {
        const { subject } = await api.updateSubject(id, patch);
        setSubjects((prev) => prev.map((s) => (s.id === id ? subject : s)));
      } catch (err) {
        setSubjects(previous);
        fail(err);
      }
    },
    [subjects, fail]
  );

  const deleteSubject = useCallback(
    async (id: Subject): Promise<boolean> => {
      const previous = subjects;
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      try {
        await api.deleteSubject(id);
        notify('Group deleted');
        return true;
      } catch (err) {
        setSubjects(previous);
        fail(err);
        return false;
      }
    },
    [subjects, fail, notify]
  );

  const reorderSubjects = useCallback(
    async (ids: Subject[]) => {
      const previous = subjects;
      const byId = new Map(subjects.map((s) => [s.id, s]));
      setSubjects(ids.map((id, i) => ({ ...(byId.get(id) as SubjectGroup), position: i })));
      try {
        const { subjects: fresh } = await api.reorderSubjects(ids);
        setSubjects(fresh);
      } catch (err) {
        setSubjects(previous);
        fail(err);
      }
    },
    [subjects, fail]
  );

  const resetAccount = useCallback(async (): Promise<boolean> => {
    try {
      await api.resetAccount();
      setActiveIssueId(null);
      await refresh();
      notify('All data cleared. Fresh start.');
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  }, [fail, notify, refresh]);

  const activeIssue = useMemo(() => {
    const chosen = issues.find((i) => i.id === activeIssueId);
    if (chosen) return chosen;
    const order = ['inprogress', 'inreview', 'todo'];
    for (const status of order) {
      const match = issues
        .filter((i) => i.status === status && i.inSprint)
        .sort((a, b) => (a.dueDate ?? '9') .localeCompare(b.dueDate ?? '9'))[0];
      if (match) return match;
    }
    return issues[0] ?? null;
  }, [issues, activeIssueId]);

  const value = useMemo(
    () => ({
      issues,
      worklog,
      summary,
      reviews,
      settings,
      subjects,
      loading,
      activeIssueId,
      setActiveIssueId,
      activeIssue,
      createIssue,
      updateIssue,
      deleteIssue,
      toggleSubtask,
      logWork,
      gradeReview,
      saveSettings,
      getSubject,
      createSubject,
      updateSubject,
      deleteSubject,
      reorderSubjects,
      resetAccount,
      refresh,
    }),
    [
      issues, worklog, summary, reviews, settings, subjects, loading, activeIssueId, activeIssue,
      createIssue, updateIssue, deleteIssue, toggleSubtask, logWork, gradeReview, saveSettings,
      getSubject, createSubject, updateSubject, deleteSubject, reorderSubjects, resetAccount, refresh,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData(): DataValue {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used inside DataProvider');
  return ctx;
}
