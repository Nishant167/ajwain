import { useEffect, useRef, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Switch } from '../components/primitives';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useAudio } from '../hooks/useAudio';
import { SUBJECT_COLOR_PALETTE } from '../lib/format';
import type { Ambient, Mood } from '../lib/types';

type ShellContext = { onStartTour: () => void };

function GroupsSettings() {
  const { subjects, createSubject, updateSubject, deleteSubject } = useData();
  const [name, setName] = useState('');
  const [keyPrefix, setKeyPrefix] = useState('');
  const [color, setColor] = useState(SUBJECT_COLOR_PALETTE[0]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function add() {
    if (!name.trim()) {
      setError('Give the group a name.');
      return;
    }
    if (!keyPrefix.trim()) {
      setError('Give it a short key, like MATH.');
      return;
    }
    setSaving(true);
    setError('');
    const created = await createSubject({
      name: name.trim(),
      keyPrefix: keyPrefix.trim(),
      color,
    });
    setSaving(false);
    if (created) {
      setName('');
      setKeyPrefix('');
      setColor(SUBJECT_COLOR_PALETTE[0]);
    }
  }

  return (
    <section className="panel" style={{ maxWidth: 620, marginTop: 18 }}>
      <h3>Groups</h3>
      <p className="setting-hint" style={{ marginTop: -8, marginBottom: 14 }}>
        Every issue belongs to a group — a subject, a class, whatever you're organizing around.
        Add as many as you like, rename or recolor them anytime.
      </p>

      {subjects.map((s) => (
        <div className="group-row" key={s.id}>
          <span className="group-swatch" style={{ background: s.color }} />
          <input
            className="input"
            value={s.name}
            aria-label={`Name for ${s.name}`}
            onChange={(e) => void updateSubject(s.id, { name: e.target.value })}
          />
          <input
            className="input prefix-input"
            value={s.keyPrefix}
            maxLength={6}
            aria-label={`Key prefix for ${s.name}`}
            onChange={(e) => void updateSubject(s.id, { keyPrefix: e.target.value })}
          />
          <span style={{ flex: 1 }} />
          <button
            className="btn btn-secondary"
            disabled={subjects.length <= 1}
            title={subjects.length <= 1 ? 'Keep at least one group' : `Delete ${s.name}`}
            onClick={() => void deleteSubject(s.id)}
          >
            Delete
          </button>
        </div>
      ))}

      <div className="group-add">
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="group-name">New group</label>
          <input
            id="group-name"
            className="input"
            placeholder="e.g. French"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
        </div>
        <div className="field">
          <label htmlFor="group-prefix">Key</label>
          <input
            id="group-prefix"
            className="input prefix-input"
            placeholder="FR"
            value={keyPrefix}
            maxLength={6}
            onChange={(e) => {
              setKeyPrefix(e.target.value);
              setError('');
            }}
          />
        </div>
        <button className="btn btn-primary" onClick={() => void add()} disabled={saving}>
          {saving ? 'Adding…' : 'Add group'}
        </button>
      </div>

      <div className="swatch-picker" style={{ marginTop: 12 }}>
        {SUBJECT_COLOR_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            className={c === color ? 'swatch active' : 'swatch'}
            style={{ background: c }}
            aria-label={`Use color ${c}`}
            onClick={() => setColor(c)}
          />
        ))}
      </div>

      {error && <div className="auth-error" style={{ marginTop: 12 }}>{error}</div>}
    </section>
  );
}

function DangerZone() {
  const { resetAccount } = useData();
  const navigate = useNavigate();
  const [confirmText, setConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);

  const canReset = confirmText.trim().toUpperCase() === 'RESET';

  async function handleReset() {
    setResetting(true);
    const ok = await resetAccount();
    setResetting(false);
    if (ok) {
      setConfirmText('');
      navigate('/dashboard');
    }
  }

  return (
    <section className="panel danger-zone" style={{ maxWidth: 620, marginTop: 18 }}>
      <h3>Danger zone</h3>
      <p className="setting-hint" style={{ marginTop: -8, marginBottom: 14 }}>
        Permanently deletes every issue, logged focus block, review, and group on this account.
        Your sign-in stays intact — you're not deleting the account, just everything in it. This
        cannot be undone.
      </p>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          className="input"
          style={{ maxWidth: 160 }}
          placeholder="Type RESET"
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          aria-label="Type RESET to confirm"
        />
        <button
          className="btn btn-danger"
          disabled={!canReset || resetting}
          onClick={() => void handleReset()}
        >
          {resetting ? 'Clearing…' : 'Reset my data'}
        </button>
      </div>
    </section>
  );
}

const MOODS: { id: Mood; label: string; blurb: string }[] = [
  { id: 'neutral', label: 'Neutral', blurb: 'The everyday look.' },
  { id: 'calm', label: 'Calm', blurb: 'Stressed today — quieter contrast, softer corners.' },
  { id: 'focused', label: 'Focused', blurb: "Feeling productive — crisper, tighter, no-nonsense." },
  { id: 'bright', label: 'Bright', blurb: 'Feeling good — warmer and a little more alive.' },
  { id: 'gentle', label: 'Gentle', blurb: 'Low energy — soft, roomy, easy on tired eyes.' },
];

function MoodSettings() {
  const { settings, saveSettings } = useData();

  return (
    <section className="panel" style={{ maxWidth: 620, marginTop: 18 }}>
      <h3>Mood</h3>
      <p className="setting-hint" style={{ marginTop: -8, marginBottom: 14 }}>
        How are you feeling today? The whole app's palette shifts to match — same data, same
        layout, different tone.
      </p>
      <div className="mood-grid">
        {MOODS.map((m) => (
          <button
            key={m.id}
            type="button"
            className={settings.mood === m.id ? 'mood-card active' : 'mood-card'}
            onClick={() => void saveSettings({ mood: m.id })}
          >
            <span className="mood-card-swatch" data-mood-preview={m.id} />
            <span className="mood-card-label">{m.label}</span>
            <span className="mood-card-blurb">{m.blurb}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function SettingsView() {
  const { user, signOut } = useAuth();
  const { settings, saveSettings } = useData();
  const { onStartTour } = useOutletContext<ShellContext>();
  const { startAmbient, stopAmbient } = useAudio();
  const [previewing, setPreviewing] = useState(false);

  // The board name field saves as you type, but binding the input directly
  // to settings.boardName and firing saveSettings() on every keystroke means
  // each keystroke kicks off its own request — if an earlier one's response
  // lands after a later one, it overwrites what you've since typed. A local
  // draft + debounce means only one save goes out, for the value you'd
  // actually settled on.
  const [boardNameDraft, setBoardNameDraft] = useState(settings.boardName);
  const boardNameTimer = useRef<number | null>(null);
  useEffect(() => setBoardNameDraft(settings.boardName), [settings.boardName]);

  function editBoardName(value: string) {
    setBoardNameDraft(value);
    if (boardNameTimer.current) window.clearTimeout(boardNameTimer.current);
    if (!value.trim()) return;
    boardNameTimer.current = window.setTimeout(() => {
      void saveSettings({ boardName: value });
    }, 500);
  }

  function commitBoardName() {
    if (boardNameTimer.current) window.clearTimeout(boardNameTimer.current);
    const trimmed = boardNameDraft.trim();
    if (!trimmed) {
      setBoardNameDraft(settings.boardName);
      return;
    }
    void saveSettings({ boardName: trimmed });
  }

  useEffect(() => stopAmbient, [stopAmbient]);

  function togglePreview() {
    if (previewing) {
      stopAmbient();
      setPreviewing(false);
    } else {
      startAmbient(settings.ambient);
      setPreviewing(true);
    }
  }

  return (
    <>
      <header className="page-head">
        <p className="eyebrow">{settings.boardName} / Settings</p>
        <h1 className="page-title">Settings</h1>
        <p className="page-sub">These follow your account, so they apply on any device.</p>
      </header>

      <section className="panel" style={{ maxWidth: 620 }}>
        <div className="setting">
          <div>
            <div className="setting-label">Signed in as</div>
            <div className="setting-hint">
              {user?.name} · {user?.email}
            </div>
          </div>
          <button className="btn btn-secondary" onClick={signOut}>
            Sign out
          </button>
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Board name</div>
            <div className="setting-hint">Shown across the app, e.g. "Semester 2" or "Finals".</div>
          </div>
          <input
            className="input"
            style={{ maxWidth: 200 }}
            value={boardNameDraft}
            maxLength={40}
            aria-label="Board name"
            onChange={(e) => editBoardName(e.target.value)}
            onBlur={commitBoardName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Quick tour</div>
            <div className="setting-hint">A guided walk through Board, Later, Focus and Review.</div>
          </div>
          <button className="btn btn-secondary" onClick={onStartTour}>
            Take the tour
          </button>
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Dark theme</div>
            <div className="setting-hint">Switch between paper and obsidian.</div>
          </div>
          <Switch
            label="Dark theme"
            on={settings.theme === 'dark'}
            onChange={() =>
              void saveSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
          />
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Focus block</div>
            <div className="setting-hint">How much time one completed block logs.</div>
          </div>
          <select
            className="select"
            value={settings.focusMin}
            onChange={(e) => void saveSettings({ focusMin: Number(e.target.value) })}
          >
            {[15, 25, 45, 60].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Break</div>
            <div className="setting-hint">Rest between focus blocks.</div>
          </div>
          <select
            className="select"
            value={settings.breakMin}
            onChange={(e) => void saveSettings({ breakMin: Number(e.target.value) })}
          >
            {[5, 10, 15].map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Ambient sound</div>
            <div className="setting-hint">Plays while a focus block is running.</div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <select
              className="select"
              value={settings.ambient}
              onChange={(e) => {
                const next = e.target.value as Ambient;
                void saveSettings({ ambient: next });
                if (previewing) {
                  if (next === 'off') {
                    stopAmbient();
                    setPreviewing(false);
                  } else {
                    startAmbient(next);
                  }
                }
              }}
            >
              <option value="off">Off</option>
              <option value="rain">Rain</option>
              <option value="brown">Deep noise</option>
              <option value="white">White noise</option>
            </select>
            <button
              className="btn btn-secondary"
              onClick={togglePreview}
              disabled={settings.ambient === 'off'}
            >
              {previewing ? 'Stop' : 'Preview'}
            </button>
          </div>
        </div>

        <div className="setting">
          <div>
            <div className="setting-label">Chime</div>
            <div className="setting-hint">A soft tone marks the end of each block.</div>
          </div>
          <Switch
            label="Completion chime"
            on={settings.chime}
            onChange={() => void saveSettings({ chime: !settings.chime })}
          />
        </div>
      </section>

      <MoodSettings />

      <GroupsSettings />

      <DangerZone />

      <section className="panel" style={{ maxWidth: 620, marginTop: 18 }}>
        <h3>Keyboard shortcuts</h3>
        <div className="setting">
          <div className="setting-label">Create an issue</div>
          <span className="chip mono">C</span>
        </div>
        <div className="setting">
          <div className="setting-label">Search issues</div>
          <span className="chip mono">/</span>
        </div>
        <div className="setting">
          <div className="setting-label">Close a dialog or leave focus mode</div>
          <span className="chip mono">Esc</span>
        </div>
      </section>
    </>
  );
}
