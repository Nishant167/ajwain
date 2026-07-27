import type {
  Briefing,
  Issue,
  IssueDraft,
  ProductivityScore,
  ReviewPreview,
  ReviewQueue,
  Settings,
  Subject,
  SubjectGroup,
  Summary,
  User,
  WorklogEntry,
} from './types';

const TOKEN_KEY = 'ajwa-in.token';

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) window.localStorage.setItem(TOKEN_KEY, token);
    else window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable — session stays in memory only */
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });

  if (res.status === 204) return undefined as T;

  let body: any = null;
  try {
    body = await res.json();
  } catch {
    /* empty body */
  }

  if (!res.ok) {
    const isAuthEndpoint = path.startsWith('/auth/');
    if (res.status === 401 && !isAuthEndpoint) {
      // A token can outlive the account it points to (see requireAuth on the
      // server). Rather than leave the app quietly failing every request,
      // drop the stale token and reload straight back to sign-in.
      setToken(null);
      if (typeof window !== 'undefined') window.location.assign('/');
    }
    throw new ApiError(body?.error ?? 'That request could not be completed.', res.status);
  }
  return body as T;
}

export const api = {
  register: (email: string, password: string, name: string) =>
    request<{ token: string; user: User }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => request<{ user: User }>('/auth/me'),

  listIssues: () => request<{ issues: Issue[] }>('/issues'),

  createIssue: (draft: IssueDraft) =>
    request<{ issue: Issue }>('/issues', { method: 'POST', body: JSON.stringify(draft) }),

  updateIssue: (id: string, patch: Partial<IssueDraft>) =>
    request<{ issue: Issue }>(`/issues/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deleteIssue: (id: string) => request<{ ok: true }>(`/issues/${id}`, { method: 'DELETE' }),

  listWorklog: () => request<{ worklog: WorklogEntry[] }>('/worklog'),

  logWork: (issueId: string | null, minutes: number) =>
    request<{ id: string }>('/worklog', {
      method: 'POST',
      body: JSON.stringify({ issueId, minutes }),
    }),

  summary: () => request<Summary>('/worklog/summary'),

  listReviews: () => request<ReviewQueue>('/reviews'),

  previewReview: (issueId: string) =>
    request<{ preview: ReviewPreview }>(`/reviews/${issueId}/preview`),

  gradeReview: (issueId: string, rating: 1 | 2 | 3 | 4) =>
    request<{ review: { dueDate: string; state: string }; ratingName: string }>(
      `/reviews/${issueId}/grade`,
      { method: 'POST', body: JSON.stringify({ rating }) }
    ),

  getSettings: () => request<{ settings: Settings }>('/settings'),

  updateSettings: (patch: Partial<Settings>) =>
    request<{ settings: Settings }>('/settings', { method: 'PATCH', body: JSON.stringify(patch) }),

  listSubjects: () => request<{ subjects: SubjectGroup[] }>('/subjects'),

  createSubject: (data: { name: string; keyPrefix: string; color: string }) =>
    request<{ subject: SubjectGroup }>('/subjects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateSubject: (id: Subject, patch: Partial<{ name: string; keyPrefix: string; color: string }>) =>
    request<{ subject: SubjectGroup }>(`/subjects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  reorderSubjects: (ids: Subject[]) =>
    request<{ subjects: SubjectGroup[] }>('/subjects/reorder', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),

  deleteSubject: (id: Subject) => request<{ ok: true }>(`/subjects/${id}`, { method: 'DELETE' }),

  resetAccount: () => request<{ ok: true }>('/account/reset', { method: 'POST' }),

  briefing: () => request<Briefing>('/insights/briefing'),

  productivityScore: () => request<ProductivityScore>('/insights/score'),
};
