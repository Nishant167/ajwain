import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAudio } from '../hooks/useAudio';
import { formatClock } from '../lib/format';
import { useData } from './DataContext';
import { useToast } from './ToastContext';

type Mode = 'focus' | 'break';

type TimerValue = {
  mode: Mode;
  remaining: number;
  total: number;
  running: boolean;
  elapsed: number;
  start: () => void;
  pause: () => void;
  toggle: () => void;
  reset: () => void;
  setMode: (mode: Mode) => void;
  zen: boolean;
  setZen: (open: boolean) => void;
};

const TimerContext = createContext<TimerValue | null>(null);

export function TimerProvider({ children }: { children: ReactNode }) {
  const { settings, activeIssue, logWork } = useData();
  const { notify } = useToast();
  const { startAmbient, stopAmbient, chime } = useAudio();

  const [mode, setModeState] = useState<Mode>('focus');
  const [total, setTotal] = useState(settings.focusMin * 60);
  const [remaining, setRemaining] = useState(settings.focusMin * 60);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [zen, setZen] = useState(false);

  const intervalRef = useRef<number | null>(null);
  // Refs let the interval callback read fresh values without being re-created.
  const activeIssueRef = useRef(activeIssue);
  const modeRef = useRef(mode);
  const totalRef = useRef(total);

  useEffect(() => {
    activeIssueRef.current = activeIssue;
  }, [activeIssue]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    totalRef.current = total;
  }, [total]);

  const clear = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const pause = useCallback(() => {
    clear();
    setRunning(false);
    stopAmbient();
  }, [clear, stopAmbient]);

  const applyMode = useCallback(
    (next: Mode) => {
      const minutes = next === 'focus' ? settings.focusMin : settings.breakMin;
      clear();
      setRunning(false);
      stopAmbient();
      setModeState(next);
      setTotal(minutes * 60);
      setRemaining(minutes * 60);
      setElapsed(0);
    },
    [settings.focusMin, settings.breakMin, clear, stopAmbient]
  );

  // Keep an idle timer in step with a settings change.
  useEffect(() => {
    if (running) return;
    const minutes = mode === 'focus' ? settings.focusMin : settings.breakMin;
    setTotal(minutes * 60);
    setRemaining((prev) => (prev === totalRef.current ? minutes * 60 : prev));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.focusMin, settings.breakMin, mode]);

  const finish = useCallback(() => {
    clear();
    setRunning(false);
    stopAmbient();

    if (modeRef.current === 'focus') {
      const minutes = Math.round(totalRef.current / 60);
      const issue = activeIssueRef.current;
      if (settings.chime) chime(false);
      void logWork(issue?.id ?? null, minutes);
      notify(`Logged ${minutes}m${issue ? ` to ${issue.key}` : ''}`);
      applyMode('break');
      window.setTimeout(() => {
        setRunning(true);
      }, 900);
    } else {
      if (settings.chime) chime(true);
      notify('Break finished. Ready for another block?');
      applyMode('focus');
    }
  }, [clear, stopAmbient, settings.chime, chime, logWork, notify, applyMode]);

  const start = useCallback(() => {
    if (intervalRef.current !== null) return;
    setRunning(true);
    if (modeRef.current === 'focus') startAmbient(settings.ambient);
    intervalRef.current = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          finish();
          return 0;
        }
        return prev - 1;
      });
      setElapsed((prev) => prev + 1);
    }, 1000);
  }, [startAmbient, settings.ambient, finish]);

  // `running` may be set by the auto-start after a focus block completes.
  useEffect(() => {
    if (running && intervalRef.current === null) start();
    if (!running) clear();
  }, [running, start, clear]);

  const toggle = useCallback(() => {
    if (running) pause();
    else start();
  }, [running, pause, start]);

  const reset = useCallback(() => {
    // Partial focus time still counts — don't punish an interrupted block.
    if (mode === 'focus' && elapsed >= 60) {
      void logWork(activeIssueRef.current?.id ?? null, Math.floor(elapsed / 60));
      notify(`Logged ${Math.floor(elapsed / 60)}m before reset`);
    }
    pause();
    setRemaining(total);
    setElapsed(0);
  }, [mode, elapsed, total, pause, logWork, notify]);

  useEffect(() => clear, [clear]);

  // Show the countdown in the tab title while a block runs.
  useEffect(() => {
    document.title = running ? `${formatClock(remaining)} · ajwa-in` : 'ajwa-in — Plan · Track · Achieve';
  }, [running, remaining]);

  const value = useMemo(
    () => ({
      mode, remaining, total, running, elapsed,
      start, pause, toggle, reset,
      setMode: applyMode,
      zen, setZen,
    }),
    [mode, remaining, total, running, elapsed, start, pause, toggle, reset, applyMode, zen]
  );

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

export function useTimer(): TimerValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimer must be used inside TimerProvider');
  return ctx;
}
