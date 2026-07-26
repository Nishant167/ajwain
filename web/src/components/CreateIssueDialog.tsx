import { useEffect, useState } from 'react';
import { useData } from '../context/DataContext';
import { PRIORITIES, STATUSES, TYPES, dayOffset } from '../lib/format';
import type { IssueType, Priority, Status, Subject } from '../lib/types';

export function CreateIssueDialog({
  initialStatus = 'todo',
  onClose,
}: {
  initialStatus?: Status;
  onClose: () => void;
}) {
  const { createIssue, subjects } = useData();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [subject, setSubject] = useState<Subject>(subjects[0]?.id ?? '');
  const [type, setType] = useState<IssueType>('topic');
  const [status, setStatus] = useState<Status>(initialStatus);
  const [priority, setPriority] = useState<Priority>('medium');
  const [dueDate, setDueDate] = useState(dayOffset(3));
  const [estimateH, setEstimateH] = useState(2);
  const [inSprint, setInSprint] = useState(true);
  const [steps, setSteps] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!subject && subjects[0]) setSubject(subjects[0].id);
  }, [subjects, subject]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit() {
    if (!title.trim()) {
      setError('Give the issue a summary.');
      return;
    }
    if (!subject) {
      setError('Create a group first, from Settings.');
      return;
    }
    setSaving(true);
    const created = await createIssue({
      title: title.trim(),
      description: description.trim(),
      subject,
      type,
      status,
      priority,
      dueDate: dueDate || null,
      estimateH,
      inSprint,
      subtasks: steps.filter((s) => s.trim()).map((s) => ({ title: s.trim() })),
    });
    setSaving(false);
    if (created) onClose();
  }

  return (
    <div
      className="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="dialog narrow" role="dialog" aria-modal="true" aria-label="Create issue">
        <h2 className="dialog-title">Create issue</h2>

        {error && <div className="auth-error">{error}</div>}

        <div className="field">
          <label htmlFor="new-title">Summary</label>
          <input
            id="new-title"
            className="input"
            value={title}
            autoFocus
            placeholder="What needs studying?"
            onChange={(e) => {
              setTitle(e.target.value);
              setError('');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void submit();
            }}
          />
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="new-type">Type</label>
            <select
              id="new-type"
              className="select"
              value={type}
              onChange={(e) => setType(e.target.value as IssueType)}
            >
              {Object.entries(TYPES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="new-subject">Group</label>
            <select
              id="new-subject"
              className="select"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="new-priority">Priority</label>
            <select
              id="new-priority"
              className="select"
              value={priority}
              onChange={(e) => setPriority(e.target.value as Priority)}
            >
              {Object.entries(PRIORITIES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="new-due">Due date</label>
            <input
              id="new-due"
              className="input"
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label htmlFor="new-estimate">Estimate (hours)</label>
            <input
              id="new-estimate"
              className="input"
              type="number"
              min={0}
              step={0.5}
              value={estimateH}
              onChange={(e) => setEstimateH(Number(e.target.value) || 0)}
            />
          </div>
          <div className="field">
            <label htmlFor="new-status">Status</label>
            <select
              id="new-status"
              className="select"
              value={status}
              onChange={(e) => setStatus(e.target.value as Status)}
            >
              {STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="new-desc">Description</label>
          <textarea
            id="new-desc"
            className="input"
            rows={3}
            value={description}
            placeholder="Anything you want to remember when you sit down to work"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Steps</label>
          {steps.map((step, index) => (
            <div className="subtask-edit" key={index}>
              <input
                className="input"
                value={step}
                placeholder={`Step ${index + 1}`}
                onChange={(e) =>
                  setSteps((prev) => prev.map((s, i) => (i === index ? e.target.value : s)))
                }
              />
              <button
                className="btn btn-secondary"
                onClick={() => setSteps((prev) => prev.filter((_, i) => i !== index))}
                aria-label={`Remove step ${index + 1}`}
              >
                Remove
              </button>
            </div>
          ))}
          <button
            className="btn btn-secondary"
            style={{ width: '100%' }}
            onClick={() => setSteps((prev) => [...prev, ''])}
          >
            Add a step
          </button>
        </div>

        <label
          style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, fontWeight: 600 }}
        >
          <input
            type="checkbox"
            checked={inSprint}
            onChange={(e) => setInSprint(e.target.checked)}
          />
          Add to this week
        </label>

        <div className="dialog-actions">
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => void submit()} disabled={saving}>
            {saving ? 'Creating…' : 'Create issue'}
          </button>
        </div>
      </div>
    </div>
  );
}
