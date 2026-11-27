let sharedAudioCtx = null;

function getAudioContextClass() {
  if (typeof window === 'undefined') return null;
  return window.AudioContext || window.webkitAudioContext || null;
}

export function getAudioState() {
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return 'unavailable';
  if (!sharedAudioCtx) return 'suspended';
  return sharedAudioCtx.state;
}

function ensureAudioContext() {
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export async function unlockAudio() {
  try {
    const ctx = ensureAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    // Silent buffer kick ensures Safari/iOS WebAudio unlocks inside user gesture
    const buffer = ctx.createBuffer(1, 1, 22050);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.start(0);
    return ctx.state === 'running';
  } catch {
    return false;
  }
}

export function installAutoUnlock(onStateChange) {
  if (typeof window === 'undefined') return () => {};

  const notify = () => onStateChange?.(getAudioState());

  const handleGesture = async () => {
    const ok = await unlockAudio();
    notify();
    if (ok) {
      window.removeEventListener('pointerdown', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    }
  };

  window.addEventListener('pointerdown', handleGesture, { passive: true });
  window.addEventListener('keydown', handleGesture, { passive: true });
  notify();

  return () => {
    window.removeEventListener('pointerdown', handleGesture);
    window.removeEventListener('keydown', handleGesture);
  };
}

const SOUND_PATTERNS = {
  // Bright 4-note service bell for incoming paid order on Kitchen Display
  new_order: [
    { freq: 523.25, delay: 0, duration: 0.22, type: 'triangle', gain: 0.22 },
    { freq: 659.25, delay: 0.12, duration: 0.22, type: 'triangle', gain: 0.22 },
    { freq: 783.99, delay: 0.24, duration: 0.26, type: 'triangle', gain: 0.24 },
    { freq: 1046.5, delay: 0.36, duration: 0.42, type: 'sine', gain: 0.26 },
  ],
  // Warm 2-note confirmation when Start Prep is clicked
  preparing: [
    { freq: 440.0, delay: 0, duration: 0.18, type: 'sine', gain: 0.18 },
    { freq: 554.37, delay: 0.13, duration: 0.28, type: 'sine', gain: 0.2 },
  ],
  // Celebratory double pickup bell when Ready is clicked
  ready: [
    { freq: 587.33, delay: 0, duration: 0.2, type: 'triangle', gain: 0.22 },
    { freq: 880.0, delay: 0.11, duration: 0.24, type: 'triangle', gain: 0.24 },
    { freq: 1174.66, delay: 0.22, duration: 0.36, type: 'sine', gain: 0.25 },
    { freq: 880.0, delay: 0.46, duration: 0.18, type: 'triangle', gain: 0.2 },
    { freq: 1174.66, delay: 0.58, duration: 0.42, type: 'sine', gain: 0.25 },
  ],
  // Gentle descending resolve when Mark Collected is clicked
  completed: [
    { freq: 783.99, delay: 0, duration: 0.16, type: 'sine', gain: 0.16 },
    { freq: 659.25, delay: 0.11, duration: 0.18, type: 'sine', gain: 0.16 },
    { freq: 523.25, delay: 0.22, duration: 0.32, type: 'sine', gain: 0.18 },
  ],
};

export async function playSound(kind) {
  const notes = SOUND_PATTERNS[kind];
  if (!notes) return false;

  try {
    const ctx = ensureAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (ctx.state !== 'running') return false;

    const baseTime = ctx.currentTime + 0.02;
    for (const note of notes) {
      const start = baseTime + note.delay;
      const end = start + note.duration;

      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = note.type || 'sine';
      osc.frequency.setValueAtTime(note.freq, start);

      gainNode.gain.setValueAtTime(0.001, start);
      gainNode.gain.linearRampToValueAtTime(note.gain || 0.2, start + 0.015);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(start);
      osc.stop(end + 0.02);
    }
    return true;
  } catch {
    return false;
  }
}

export function playSoundForOrderStatus(status) {
  if (status === 'queued') return playSound('new_order');
  if (status === 'preparing' || status === 'ready' || status === 'completed') {
    return playSound(status);
  }
  return Promise.resolve(false);
}
