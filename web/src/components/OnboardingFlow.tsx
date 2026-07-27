import { useState } from 'react';
import { useData } from '../context/DataContext';
import { SUBJECT_COLOR_PALETTE } from '../lib/format';

const TOUR = [
  { name: 'Board', blurb: "This week's work. Drag a card between columns as you make progress." },
  { name: 'Later', blurb: "Everything not scheduled yet. Move it up when you're ready for it." },
  { name: 'Focus', blurb: 'A timer that logs real minutes against whatever you\u2019re working on.' },
  { name: 'Review', blurb: 'Once you mark something mastered, it resurfaces right before you\u2019d forget it.' },
];

export function OnboardingFlow({ onFinish }: { onFinish: () => void }) {
  const { createSubject } = useData();
  const [step, setStep] = useState(0);

  const [name, setName] = useState('');
  const [keyPrefix, setKeyPrefix] = useState('');
  const [color, setColor] = useState(SUBJECT_COLOR_PALETTE[0]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function createFirstGroup() {
    if (!name.trim()) {
      setError('Give it a name.');
      return;
    }
    if (!keyPrefix.trim()) {
      setError('Give it a short key, like MATH.');
      return;
    }
    setSaving(true);
    setError('');
    const created = await createSubject({ name: name.trim(), keyPrefix: keyPrefix.trim(), color });
    setSaving(false);
    if (created) setStep(2);
  }

  return (
    <div className="backdrop">
      <div className="dialog narrow onboarding-dialog" role="dialog" aria-modal="true" aria-label="Get started">
        <div className="onboarding-dots">
          {[0, 1, 2].map((i) => (
            <span key={i} className={i === step ? 'onboarding-dot active' : 'onboarding-dot'} />
          ))}
        </div>

        {step === 0 && (
          <>
            <h2 className="dialog-title">Welcome to ajwa-in</h2>
            <p className="setting-hint" style={{ marginBottom: 20 }}>
              Plan what you need to study, then log the hours you actually put in. No sample
              data, no fake board — you start from a blank one and build it around what you're
              actually taking this term.
            </p>
            <div className="dialog-actions">
              <button className="btn btn-primary" onClick={() => setStep(1)}>
                Get started
              </button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="dialog-title">What are you studying?</h2>
            <p className="setting-hint" style={{ marginBottom: 16 }}>
              Groups are how issues get organized — one per subject, class, or project. Add your
              first one; you can add more, rename or recolor any of them later from Settings.
            </p>

            {error && <div className="auth-error" style={{ marginBottom: 12 }}>{error}</div>}

            <div className="field">
              <label htmlFor="onboarding-name">Name</label>
              <input
                id="onboarding-name"
                className="input"
                placeholder="e.g. Chemistry"
                value={name}
                autoFocus
                onChange={(e) => {
                  setName(e.target.value);
                  setError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void createFirstGroup();
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="onboarding-prefix">Key</label>
              <input
                id="onboarding-prefix"
                className="input prefix-input"
                placeholder="CHEM"
                maxLength={6}
                value={keyPrefix}
                onChange={(e) => {
                  setKeyPrefix(e.target.value);
                  setError('');
                }}
              />
            </div>

            <div className="swatch-picker" style={{ marginTop: 4, marginBottom: 4 }}>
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

            <div className="dialog-actions">
              <button className="btn btn-secondary" onClick={() => setStep(0)}>
                Back
              </button>
              <button className="btn btn-primary" onClick={() => void createFirstGroup()} disabled={saving}>
                {saving ? 'Creating…' : 'Create group'}
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="dialog-title">Here's the layout</h2>
            <div className="onboarding-tour">
              {TOUR.map((t) => (
                <div className="onboarding-tour-row" key={t.name}>
                  <span className="onboarding-tour-name">{t.name}</span>
                  <span className="onboarding-tour-blurb">{t.blurb}</span>
                </div>
              ))}
            </div>
            <div className="dialog-actions">
              <button className="btn btn-secondary" onClick={() => setStep(1)}>
                Back
              </button>
              <button className="btn btn-primary" onClick={onFinish}>
                Start using ajwa-in
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
