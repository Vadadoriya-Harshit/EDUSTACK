// Lightweight synthesized Apple-style glass UI feedback using the Web Audio API (no external audio assets).
const STORAGE_KEY = 'edustack-sound';

let ctx = null;
const listeners = new Set();

export function isSoundEnabled() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSoundEnabled(next) {
  try {
    localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
  } catch {
    /* ignore storage errors */
  }
  listeners.forEach((fn) => fn(Boolean(next)));
}

export function subscribeSound(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function getContext() {
  if (typeof window === 'undefined' || !isSoundEnabled()) return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!ctx) ctx = new AudioCtx();
  if (ctx.state === 'suspended') {
    // Only resume cleanly inside/after user activation; ignore autoplay block errors silently.
    ctx.resume().catch(() => {});
  }
  return ctx.state === 'running' ? ctx : null;
}

function tone({ freq = 700, endFreq, type = 'sine', duration = 0.06, gain = 0.024, delay = 0 }) {
  try {
    const audio = getContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.exponentialRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.35));
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    /* audio optional */
  }
}

export const sound = {
  tap() {
    tone({ freq: 760, endFreq: 520, type: 'sine', duration: 0.045, gain: 0.02 });
  },
  toggle(on = true) {
    tone({ freq: on ? 540 : 660, endFreq: on ? 820 : 440, type: 'triangle', duration: 0.065, gain: 0.024 });
  },
  success() {
    tone({ freq: 880, type: 'sine', duration: 0.09, gain: 0.026, delay: 0 });
    tone({ freq: 1174.66, type: 'sine', duration: 0.14, gain: 0.028, delay: 0.055 });
  },
  reward() {
    tone({ freq: 783.99, type: 'sine', duration: 0.08, gain: 0.024, delay: 0 });
    tone({ freq: 987.77, type: 'sine', duration: 0.09, gain: 0.026, delay: 0.055 });
    tone({ freq: 1174.66, type: 'sine', duration: 0.11, gain: 0.028, delay: 0.11 });
    tone({ freq: 1567.98, type: 'sine', duration: 0.16, gain: 0.024, delay: 0.17 });
  },
  error() {
    tone({ freq: 310, endFreq: 240, type: 'triangle', duration: 0.08, gain: 0.026, delay: 0 });
    tone({ freq: 240, endFreq: 185, type: 'triangle', duration: 0.11, gain: 0.022, delay: 0.075 });
  },
};
