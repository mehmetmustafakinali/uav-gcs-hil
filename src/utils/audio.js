// Web Audio API synthesized cockpit tones (optional, disabled by default)

let audioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone({ freq, endFreq = null, duration = 0.12, type = 'sine', gain = 0.06, delay = 0 }) {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const vol = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }

  vol.gain.setValueAtTime(0.0001, now);
  vol.gain.linearRampToValueAtTime(gain, now + 0.012);
  vol.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(vol);
  vol.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playArmCue() {
  playTone({ freq: 520, endFreq: 780, duration: 0.1, type: 'triangle', gain: 0.06, delay: 0 });
  playTone({ freq: 780, endFreq: 1040, duration: 0.14, type: 'triangle', gain: 0.06, delay: 0.09 });
}

export function playDisarmCue() {
  playTone({ freq: 680, endFreq: 340, duration: 0.16, type: 'triangle', gain: 0.05, delay: 0 });
}

export function playRthCue() {
  playTone({ freq: 880, duration: 0.08, type: 'sine', gain: 0.05, delay: 0 });
  playTone({ freq: 880, duration: 0.08, type: 'sine', gain: 0.05, delay: 0.11 });
}

export function playAlarmCue() {
  playTone({ freq: 920, endFreq: 660, duration: 0.16, type: 'sawtooth', gain: 0.04, delay: 0 });
}

export function playWaypointCue() {
  playTone({ freq: 1180, endFreq: 1320, duration: 0.06, type: 'sine', gain: 0.035, delay: 0 });
}
