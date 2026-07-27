import { useMemo, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { IssueCard } from '../components/IssueCard';
import { CreateIssueDialog } from '../components/CreateIssueDialog';
import { IssueDialog } from '../components/IssueDialog';
import { useData } from '../context/DataContext';
import { STATUSES, TYPES } from '../lib/format';
import type { IssueType, Status, Subject } from '../lib/types';

type ShellContext = { search: string };

export function BoardView() {
  const { search } = useOutletContext<ShellContext>();
  const { issues, loading, updateIssue, setActiveIssueId, subjects, settings } = useData();
  const navigate = useNavigate();

  const [subject, setSubject] = useState<Subject | 'all'>('all');
  const [type, setType] = useState<IssueType | 'all'>('all');
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<Status | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [createIn, setCreateIn] = useState<Status | null>(null);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return issues.filter((i) => {
      if (!i.inSprint) return false;
      if (subject !== 'all' && i.subject !== subject) return false;
      if (type !== 'all' && i.type !== type) return false;
      if (q && !i.title.toLowerCase().includes(q) && !i.key.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [issues, search, subject, type]);

  const openIssue = issues.find((i) => i.id === openId) ?? null;
  const filtered = subject !== 'all' || type !== 'all' || search.trim().length > 0;

  function handleDrop(status: Status) {
    setDropTarget(null);
    if (!dragId) return;
    const issue = issues.find((i) => i.id === dragId);
    setDragId(null);
    if (!issue || issue.status === status) return;
    void updateIssue(issue.id, { status });
  }

  if (loading) return <p className="center-note">Loading your board…</p>;

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Board</p>
        <h1 className="page-title">This week</h1>
        <p className="page-sub">
          {visible.length} issue{visible.length === 1 ? '' : 's'} planned for this week. Drag a card
          to change its status.
        </p>
      </header>

      <div className="filters">
        <select
          className="select"
          value={subject}
          onChange={(e) => setSubject(e.target.value as Subject | 'all')}
          aria-label="Filter by group"
        >
          <option value="all">All groups</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          value={type}
          onChange={(e) => setType(e.target.value as IssueType | 'all')}
          aria-label="Filter by type"
        >
          <option value="all">All types</option>
          {Object.entries(TYPES).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>

        {filtered && (
          <button
            className="btn"
            onClick={() => {
              setSubject('all');
              setType('all');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      <div className="board">
        {STATUSES.map((column) => {
          const cards = visible.filter((i) => i.status === column.key);
          return (
            <section
              key={column.key}
              className={dropTarget === column.key ? 'column drop-target' : 'column'}
              onDragOver={(e) => {
                e.preventDefault();
                setDropTarget(column.key);
              }}
              onDragLeave={() => setDropTarget((prev) => (prev === column.key ? null : prev))}
              onDrop={() => handleDrop(column.key)}
            >
              <div className="column-head">
                <span className="eyebrow">{column.label}</span>
                <span className="column-count mono">{cards.length}</span>
              </div>

              {cards.length === 0 && <p className="column-empty">Nothing here</p>}

              {cards.map((issue) => (
                <IssueCard
                  key={issue.id}
                  issue={issue}
                  dragging={dragId === issue.id}
                  onOpen={setOpenId}
                  onDragStart={setDragId}
                  onDragEnd={() => setDragId(null)}
                />
              ))}

              <button className="column-add" onClick={() => setCreateIn(column.key)}>
                + Create issue
              </button>
            </section>
          );
        })}
      </div>

      {openIssue && (
        <IssueDialog
          issue={openIssue}
          onClose={() => setOpenId(null)}
          onStartFocus={() => {
            setActiveIssueId(openIssue.id);
            navigate('/focus');
          }}
        />
      )}

      {createIn && (
        <CreateIssueDialog initialStatus={createIn} onClose={() => setCreateIn(null)} />
      )}
    </>
  );
}
