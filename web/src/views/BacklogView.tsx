import { useMemo, useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router-dom';
import { IssueDialog } from '../components/IssueDialog';
import { PriorityIcon, SubjectTag, TypeIcon } from '../components/primitives';
import { useData } from '../context/DataContext';
import { STATUSES, dueLabel, daysUntil, formatMinutes } from '../lib/format';
import type { Issue, Status, Subject } from '../lib/types';

type ShellContext = { search: string; onCreate: () => void };

export function BacklogView() {
  const { search, onCreate } = useOutletContext<ShellContext>();
  const { issues, loading, updateIssue, setActiveIssueId, subjects, settings } = useData();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [subject, setSubject] = useState<Subject | 'all'>(searchParams.get('group') ?? 'all');
  const [openId, setOpenId] = useState<string | null>(null);

  const { thisWeek, later } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pass = (i: Issue) => {
      if (subject !== 'all' && i.subject !== subject) return false;
      if (q && !i.title.toLowerCase().includes(q) && !i.key.toLowerCase().includes(q)) return false;
      return true;
    };
    return {
      thisWeek: issues.filter((i) => i.inSprint && pass(i)),
      later: issues.filter((i) => !i.inSprint && pass(i)),
    };
  }, [issues, search, subject]);

  const openIssue = issues.find((i) => i.id === openId) ?? null;

  if (loading) return <p className="center-note">Loading…</p>;

  function Section({
    title,
    list,
    inSprint,
  }: {
    title: string;
    list: Issue[];
    inSprint: boolean;
  }) {
    const hours = list.reduce((sum, i) => sum + i.estimateH, 0);
    const logged = list.reduce((sum, i) => sum + i.loggedMinutes, 0);

    return (
      <section className="week-section">
        <header className="week-section-head">
          <h2 className="week-section-title">{title}</h2>
          <span className="week-section-meta mono">
            {list.length} issues · {hours}h estimated · {formatMinutes(logged)} logged
          </span>
        </header>

        {list.length === 0 ? (
          <p className="rows-empty">
            {inSprint
              ? 'Nothing planned for this week yet. Move something up from Later.'
              : 'Later is empty. Anything you create with "Add to this week" unchecked lands here.'}
          </p>
        ) : (
          list.map((issue) => {
            const overdue = (daysUntil(issue.dueDate) ?? 0) < 0 && issue.status !== 'done';
            return (
              <div
                key={issue.id}
                className={issue.status === 'done' ? 'issue-row done' : 'issue-row'}
                onClick={() => setOpenId(issue.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') setOpenId(issue.id);
                }}
              >
                <TypeIcon type={issue.type} />
                <span className="issue-key">{issue.key}</span>
                <span className="issue-row-title">{issue.title}</span>

                <div className="row-meta" onClick={(e) => e.stopPropagation()}>
                  <SubjectTag subject={issue.subject} label={false} />
                  <PriorityIcon priority={issue.priority} />
                  <span className={overdue ? 'chip overdue' : 'chip'}>
                    {dueLabel(issue.dueDate)}
                  </span>
                  <span className="chip mono">{issue.estimateH}h</span>

                  <select
                    className="select"
                    style={{ width: 130 }}
                    value={issue.status}
                    aria-label={`Status for ${issue.key}`}
                    onChange={(e) => void updateIssue(issue.id, { status: e.target.value as Status })}
                  >
                    {STATUSES.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.label}
                      </option>
                    ))}
                  </select>

                  <button
                    className="btn btn-secondary"
                    onClick={() => void updateIssue(issue.id, { inSprint: !issue.inSprint })}
                  >
                    {inSprint ? 'To Later' : 'To this week'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>
    );
  }

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Later</p>
        <h1 className="page-title">Later</h1>
        <p className="page-sub">Everything on your plate, planned or not.</p>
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

        <span className="spacer" />

        <button className="btn btn-primary" onClick={onCreate}>
          New issue
        </button>
      </div>

      <Section title="This week" list={thisWeek} inSprint />
      <Section title="Later" list={later} inSprint={false} />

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
    </>
  );
}
