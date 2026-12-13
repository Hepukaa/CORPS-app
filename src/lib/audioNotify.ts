// Synthesized Web Audio API notification chime for incoming DMs, Party Chat, and Permission Requests.

const PING_MUTE_KEY = '3g3_corps_ping_muted_v1';

let sharedAudioCtx: AudioContext | null = null;
let lastPingAtMs = 0;

export function isMessagePingMuted(): boolean {
  try {
    return localStorage.getItem(PING_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setMessagePingMuted(muted: boolean): void {
  try {
    localStorage.setItem(PING_MUTE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Play a subtle, crisp two-tone notification chime.
 * - 'message': warm ascending chime (DM / Party Chat)
 * - 'request': slightly brighter attention chime (Carry / Medical permission request)
 */
export function playNotificationPing(kind: 'message' | 'request' = 'message'): void {
  if (isMessagePingMuted()) return;
  const nowMs = Date.now();
  if (nowMs - lastPingAtMs < 650) return; // debounce rapid bursts
  lastPingAtMs = nowMs;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const t0 = ctx.currentTime + 0.01;
    const notes = kind === 'request' ? [660, 880, 1046.5] : [587.33, 880];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t0 + idx * 0.085);

      gain.gain.setValueAtTime(0.0001, t0 + idx * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.09, t0 + idx * 0.085 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + idx * 0.085 + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0 + idx * 0.085);
      osc.stop(t0 + idx * 0.085 + 0.24);
    });
  } catch {
    // Ignore autoplay restriction errors before first user gesture
  }
}
