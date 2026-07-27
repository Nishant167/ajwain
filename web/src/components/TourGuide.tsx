import { useEffect, useState } from 'react';

type Step = { target: string; title: string; body: string };

const STEPS: Step[] = [
  {
    target: 'dashboard',
    title: 'Home',
    body: "Your daily briefing and productivity score, recomputed fresh every time you open it.",
  },
  {
    target: 'board',
    title: 'Board',
    body: "This week's work. Drag a card between columns as you make progress on it.",
  },
  {
    target: 'backlog',
    title: 'Later',
    body: "Everything not scheduled for this week yet. Move something up when you're ready for it.",
  },
  {
    target: 'focus',
    title: 'Focus',
    body: 'A timer that logs real minutes against whatever you\u2019re working on \u2014 no guessing later.',
  },
  {
    target: 'review',
    title: 'Review',
    body: 'Once you mark something mastered, it resurfaces right before you\u2019d naturally forget it.',
  },
];

/** The first data-tour="X" element that's actually rendered visibly right now
    (desktop rail and mobile nav both carry the same attribute; whichever the
    current viewport shows is the one worth spotlighting). */
function findVisibleTarget(name: string): HTMLElement | null {
  const candidates = document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`);
  for (const el of candidates) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) return el;
  }
  return null;
}

export function TourGuide({ onFinish }: { onFinish: () => void }) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    function measure() {
      const el = findVisibleTarget(STEPS[step].target);
      setRect(el ? el.getBoundingClientRect() : null);
    }
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  const current = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <>
      <div className="tour-backdrop" onClick={onFinish} />

      {rect && (
        <div
          className="tour-cutout"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      )}

      <div className="tour-card">
        <div className="onboarding-dots">
          {STEPS.map((s, i) => (
            <span key={s.target} className={i === step ? 'onboarding-dot active' : 'onboarding-dot'} />
          ))}
        </div>
        <h2 className="dialog-title" style={{ marginBottom: 8 }}>{current.title}</h2>
        <p className="setting-hint" style={{ marginBottom: 18 }}>{current.body}</p>
        <div className="dialog-actions">
          <button className="btn btn-secondary" onClick={onFinish}>
            Skip
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {step > 0 && (
              <button className="btn btn-secondary" onClick={() => setStep((s) => s - 1)}>
                Back
              </button>
            )}
            <button
              className="btn btn-primary"
              onClick={() => (isLast ? onFinish() : setStep((s) => s + 1))}
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
