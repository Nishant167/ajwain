import { useCallback, useRef } from 'react';
import type { Ambient } from '../lib/types';

/**
 * Ambient beds and chimes are synthesised at runtime, so the app ships with no
 * audio files and works offline.
 */
export function useAudio() {
  const ctxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const context = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return null;
    if (!ctxRef.current) ctxRef.current = new Ctor();
    if (ctxRef.current.state === 'suspended') void ctxRef.current.resume();
    return ctxRef.current;
  }, []);

  const stopAmbient = useCallback(() => {
    const ctx = ctxRef.current;
    const gain = gainRef.current;
    const source = sourceRef.current;
    if (ctx && gain) {
      try {
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.4);
      } catch {
        /* node already torn down */
      }
    }
    if (source) {
      window.setTimeout(() => {
        try {
          source.stop();
        } catch {
          /* already stopped */
        }
      }, 500);
    }
    sourceRef.current = null;
    gainRef.current = null;
  }, []);

  const startAmbient = useCallback(
    (kind: Ambient) => {
      stopAmbient();
      if (kind === 'off') return;
      const ctx = context();
      if (!ctx) return;

      const length = 2 * ctx.sampleRate;
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let last = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        if (kind === 'brown') {
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.2;
        } else {
          data[i] = white;
        }
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      if (kind === 'rain') {
        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 380;
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 1400;
        source.connect(highpass);
        highpass.connect(lowpass);
        lowpass.connect(gain);
      } else if (kind === 'brown') {
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 700;
        source.connect(lowpass);
        lowpass.connect(gain);
      } else {
        source.connect(gain);
      }

      gain.connect(ctx.destination);
      gain.gain.linearRampToValueAtTime(kind === 'white' ? 0.035 : 0.07, ctx.currentTime + 1.2);
      source.start();

      sourceRef.current = source;
      gainRef.current = gain;
    },
    [context, stopAmbient]
  );

  const chime = useCallback(
    (rising: boolean) => {
      const ctx = context();
      if (!ctx) return;
      [0, 0.18].forEach((delay, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = rising ? (index ? 784 : 587) : index ? 392 : 523;
        gain.gain.setValueAtTime(0, ctx.currentTime + delay);
        gain.gain.linearRampToValueAtTime(0.12, ctx.currentTime + delay + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + delay + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + delay);
        osc.stop(ctx.currentTime + delay + 1);
      });
    },
    [context]
  );

  return { startAmbient, stopAmbient, chime };
}
