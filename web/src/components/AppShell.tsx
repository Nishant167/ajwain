import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useTimer } from '../context/TimerContext';
import { formatClock } from '../lib/format';
import { CreateIssueDialog } from './CreateIssueDialog';
import { OnboardingFlow } from './OnboardingFlow';
import { TourGuide } from './TourGuide';
import { ZenMode } from './ZenMode';

const ICONS = {
  dashboard: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="8" height="10" rx="1.5" />
      <rect x="13" y="3" width="8" height="6" rx="1.5" />
      <rect x="13" y="11" width="8" height="10" rx="1.5" />
      <rect x="3" y="15" width="8" height="6" rx="1.5" />
    </svg>
  ),
  board: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="5" height="16" rx="1.5" />
      <rect x="10" y="4" width="5" height="11" rx="1.5" />
      <rect x="17" y="4" width="4" height="14" rx="1.5" />
    </svg>
  ),
  backlog: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <path d="M4 6h16M4 12h16M4 18h10" />
    </svg>
  ),
  reports: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 19V10M10 19V5M16 19v-6M21 19H3" />
    </svg>
  ),
  focus: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l2.5 2" />
    </svg>
  ),
  review: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12a9 9 0 11-3.5-7.1M21 4v4h-4" />
    </svg>
  ),
  settings: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 7h9M17.5 7H20M4 12h2.5M11 12H20M4 17h9M17.5 17H20" />
      <circle cx="14" cy="7" r="2.2" />
      <circle cx="8.5" cy="12" r="2.2" />
      <circle cx="14" cy="17" r="2.2" />
    </svg>
  ),
};

export function AppShell({
  search,
  onSearch,
}: {
  search: string;
  onSearch: (value: string) => void;
}) {
  const { user, signOut } = useAuth();
  const { issues, reviews, settings, saveSettings, subjects, loading } = useData();
  const dueCount = reviews?.dueCount ?? 0;
  const { running, remaining, zen } = useTimer();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean | null>(null);
  const [showTour, setShowTour] = useState(false);
  const [avatarMenuOpen, setAvatarMenuOpen] = useState(false);

  // Two-character mark for the board tile, derived from the board's own name
  // ("Semester 2" -> "S2", "Chemistry" -> "CH") so it stays in sync when
  // someone renames it.
  const boardMark = (() => {
    const words = settings.boardName.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '\u2014';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  })();

  useEffect(() => {
    if (!loading && showOnboarding === null) {
      setShowOnboarding(subjects.length === 0);
    }
  }, [loading, subjects.length, showOnboarding]);

  const sprintCount = issues.filter((i) => i.inSprint && i.status !== 'done').length;
  const backlogCount = issues.filter((i) => !i.inSprint).length;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName)) return;
      if (e.key === 'c') {
        e.preventDefault();
        setCreating(true);
      }
      if (e.key === '/') {
        e.preventDefault();
        document.getElementById('global-search')?.focus();
      }
      if (e.key === 'Escape') setAvatarMenuOpen(false);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!avatarMenuOpen) return;
    function onClick(e: MouseEvent) {
      if (!(e.target as HTMLElement).closest('.avatar-menu-wrap')) setAvatarMenuOpen(false);
    }
    window.addEventListener('click', onClick);
    return () => window.removeEventListener('click', onClick);
  }, [avatarMenuOpen]);

  const initials = (user?.name ?? 'You')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <header className="topbar">
        <a className="brand" href="/dashboard" onClick={(e) => { e.preventDefault(); navigate('/dashboard'); }}>
          <img
            src="/logo-mark.png"
            alt="ajwa-in"
            style={{ height: 28, width: 'auto', display: 'block' }}
          />
          ajwa-in
        </a>

        <span className="spacer" />

        {searchOpen ? (
          <div className="topbar-search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              id="global-search"
              className="input"
              type="search"
              autoFocus
              value={search}
              placeholder="Search issues"
              onChange={(e) => onSearch(e.target.value)}
              onBlur={() => {
                if (!search) setSearchOpen(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  onSearch('');
                  setSearchOpen(false);
                }
              }}
            />
          </div>
        ) : (
          <button className="icon-btn" aria-label="Search issues" onClick={() => setSearchOpen(true)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
          </button>
        )}

        {running && (
          <button
            className="btn btn-secondary mono"
            onClick={() => navigate('/focus')}
            title="Focus block running"
          >
            {formatClock(remaining)}
          </button>
        )}

        <button
          className="icon-btn"
          aria-label="Toggle theme"
          onClick={() => void saveSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
        >
          {settings.theme === 'dark' ? (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z" />
            </svg>
          )}
        </button>

        <div className="avatar-menu-wrap">
          <button
            className="avatar"
            aria-haspopup="true"
            aria-expanded={avatarMenuOpen}
            title={user?.name}
            onClick={() => setAvatarMenuOpen((o) => !o)}
          >
            {initials}
          </button>
          {avatarMenuOpen && (
            <div className="avatar-menu">
              <div className="avatar-menu-name">{user?.name}</div>
              <div className="avatar-menu-email">{user?.email}</div>
              <button
                className="avatar-menu-item"
                onClick={() => {
                  setAvatarMenuOpen(false);
                  navigate('/settings');
                }}
              >
                Settings
              </button>
              <button className="avatar-menu-item danger" onClick={signOut}>
                Sign out
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="shell">
        <nav className="rail">
          <div className="rail-project">
            <span className="rail-project-mark">{boardMark}</span>
            <div>
              <div className="rail-project-name">{settings.boardName}</div>
              <div className="rail-project-meta">Study board</div>
            </div>
          </div>

          <p className="eyebrow rail-group">Planning</p>
          <NavLink className="rail-link" to="/dashboard" data-tour="dashboard">
            {ICONS.dashboard} Dashboard
          </NavLink>
          <NavLink className="rail-link" to="/board" data-tour="board">
            {ICONS.board} Board <span className="rail-count mono">{sprintCount}</span>
          </NavLink>
          <NavLink className="rail-link" to="/backlog" data-tour="backlog">
            {ICONS.backlog} Later <span className="rail-count mono">{backlogCount}</span>
          </NavLink>
          <NavLink className="rail-link" to="/reports">
            {ICONS.reports} Reports
          </NavLink>

          <p className="eyebrow rail-group">Work</p>
          <NavLink className="rail-link" to="/review" data-tour="review">
            {ICONS.review} Review{' '}
            {dueCount > 0 && (
              <span
                className="rail-count"
                style={{
                  background: 'var(--accent)',
                  color: 'var(--accent-ink)',
                  borderRadius: 999,
                  padding: '0 7px',
                  fontWeight: 700,
                }}
              >
                {dueCount}
              </span>
            )}
          </NavLink>
          <NavLink className="rail-link" to="/focus" data-tour="focus">
            {ICONS.focus} Focus
          </NavLink>
          <NavLink className="rail-link" to="/settings">
            {ICONS.settings} Settings
          </NavLink>
        </nav>

        <main className="main">
          <Outlet context={{ search, onCreate: () => setCreating(true), onStartTour: () => setShowTour(true) }} />
        </main>
      </div>

      <nav className="mobile-nav">
        <NavLink to="/dashboard" data-tour="dashboard">{ICONS.dashboard} Home</NavLink>
        <NavLink to="/board" data-tour="board">{ICONS.board} Board</NavLink>
        <NavLink to="/backlog" data-tour="backlog">{ICONS.backlog} Later</NavLink>
        <NavLink to="/review" data-tour="review">
          {ICONS.review} Review{dueCount > 0 ? ` (${dueCount})` : ''}
        </NavLink>
        <NavLink to="/focus" data-tour="focus">{ICONS.focus} Focus</NavLink>
        <NavLink to="/settings">{ICONS.settings} Settings</NavLink>
      </nav>

      {creating && <CreateIssueDialog onClose={() => setCreating(false)} />}
      {zen && <ZenMode />}
      {showOnboarding && (
        <OnboardingFlow
          onFinish={() => {
            setShowOnboarding(false);
            setShowTour(true);
          }}
        />
      )}
      {showTour && <TourGuide onFinish={() => setShowTour(false)} />}
    </>
  );
}
