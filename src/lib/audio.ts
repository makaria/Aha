let audioCtx: AudioContext | null = null;
const rawBytesCache = new Map<string, Promise<ArrayBuffer>>();
const decodedBuffers = new WeakMap<AudioContext, Map<string, AudioBuffer>>();
const decodingPromises = new WeakMap<AudioContext, Map<string, Promise<AudioBuffer | null>>>();

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (audioCtx && (!(audioCtx instanceof Ctor) || audioCtx.state === "closed")) {
    audioCtx = null;
  }
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  const state = audioCtx.state as string;
  if (state === "suspended" || state === "interrupted") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function fetchRawBytes(url: string): Promise<ArrayBuffer> {
  const existing = rawBytesCache.get(url);
  if (existing) return existing;

  let promise: Promise<ArrayBuffer>;
  if (url.startsWith("data:")) {
    promise = Promise.resolve().then(() => {
      const commaIdx = url.indexOf(",");
      const base64 = commaIdx === -1 ? "" : url.slice(commaIdx + 1);
      const bin = atob(base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
      }
      return bytes.buffer;
    });
  } else {
    promise = fetch(url).then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch audio clip: ${res.status}`);
      }
      return res.arrayBuffer();
    });
  }

  const guarded = promise.catch((err) => {
    rawBytesCache.delete(url);
    throw err;
  });
  rawBytesCache.set(url, guarded);
  return guarded;
}

function getContextMap<V>(
  weak: WeakMap<AudioContext, Map<string, V>>,
  ctx: AudioContext,
): Map<string, V> {
  let map = weak.get(ctx);
  if (!map) {
    map = new Map<string, V>();
    weak.set(ctx, map);
  }
  return map;
}

function decodeAudioClip(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
  const buffers = getContextMap(decodedBuffers, ctx);
  const cached = buffers.get(url);
  if (cached) return Promise.resolve(cached);

  const pending = getContextMap(decodingPromises, ctx);
  const inflight = pending.get(url);
  if (inflight) return inflight;

  const task = fetchRawBytes(url)
    .then((raw) => ctx.decodeAudioData(raw.slice(0)))
    .then((decoded) => {
      buffers.set(url, decoded);
      pending.delete(url);
      return decoded;
    })
    .catch(() => {
      pending.delete(url);
      return null;
    });

  pending.set(url, task);
  return task;
}

/**
 * Fetches audio bytes early (and decodes immediately if an AudioContext exists)
 * so the first click plays with zero network/decode delay.
 */
export function preloadAudioClip(url: string): void {
  if (typeof window === "undefined") return;
  void fetchRawBytes(url).catch(() => {});
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (audioCtx && Ctor && audioCtx instanceof Ctor) {
    void decodeAudioClip(audioCtx, url).catch(() => {});
  }
}

/**
 * Unlocks/resumes the shared AudioContext during a user gesture and warms up
 * decoding for all preloaded audio clips.
 */
export function unlockAudioContext(): AudioContext | null {
  const ctx = getAudioContext();
  if (!ctx) return null;
  for (const url of rawBytesCache.keys()) {
    void decodeAudioClip(ctx, url).catch(() => {});
  }
  return ctx;
}

/**
 * Plays a short SFX clip through Web Audio `AudioBufferSourceNode` so it
 * never triggers OS media/Now Playing controls.
 */
export function playAudioClip(url: string, gainPeak = 1): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const start = (buffer: AudioBuffer) => {
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(0);
  };

  const cached = decodedBuffers.get(ctx)?.get(url);
  if (cached && ctx.state === "running") {
    start(cached);
    return;
  }

  const state = ctx.state as string;
  const ready =
    state === "suspended" || state === "interrupted"
      ? ctx.resume().catch(() => {})
      : Promise.resolve();
  void Promise.all([ready, decodeAudioClip(ctx, url)])
    .then(([, buf]) => {
      if (buf) start(buf);
    })
    .catch(() => {});
}

export function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType,
  gainPeak: number,
  delaySec = 0,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.01);
}
