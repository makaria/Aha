import { getAudioContext } from "@/lib/audio";
import successSoundUrl from "../assets/success.mp3";

let cachedFlameBuffer: AudioBuffer | null = null;
let cachedSuccessAudio: HTMLAudioElement | null = null;

/**
 * Generates a cached ~0.95s pink/brown blended noise buffer (Paul Kellet 7-pole
 * pink filter + gentle 1-pole brownian smoothing) for warm 100-600 Hz flame roar.
 */
function getFlameNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedFlameBuffer && cachedFlameBuffer.sampleRate === ctx.sampleRate) {
    return cachedFlameBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.95);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let brown = 0;
  let maxAbs = 0.001;

  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;

    brown = brown * 0.96 + pink * 0.04;
    const sample = pink * 0.45 + brown * 1.8;
    data[i] = sample;
    const abs = Math.abs(sample);
    if (abs > maxAbs) maxAbs = abs;
  }

  const norm = 1 / maxAbs;
  for (let i = 0; i < length; i++) {
    data[i] *= norm;
  }

  cachedFlameBuffer = buffer;
  return buffer;
}

/**
 * Spectrally modeled WebAudio SFX emulating the original Lava WAV clips:
 * - Fire -> Water (wasFire === true): crisp rising water-drop chirp (530 Hz -> 3400 Hz over 0.115s).
 * - Water -> Fire (wasFire === false): warm 0.86s flame roar peaking around 0.19s (130-560 Hz).
 */
export function playTotemToggleSound(wasFire: boolean, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  if (wasFire) {
    // Rising water-drop chirp (emulating water.wav)
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(530, now);
    osc.frequency.exponentialRampToValueAtTime(3400, now + 0.115);

    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.004);
    gain.gain.setValueAtTime(0.22, now + 0.095);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.125);

    // Subtle 2nd-harmonic droplet sheen on the upper sweep
    const sheen = ctx.createOscillator();
    const sheenGain = ctx.createGain();
    sheen.type = "sine";
    sheen.frequency.setValueAtTime(1060, now + 0.04);
    sheen.frequency.exponentialRampToValueAtTime(5400, now + 0.115);
    sheenGain.gain.setValueAtTime(0.0005, now + 0.04);
    sheenGain.gain.linearRampToValueAtTime(0.03, now + 0.07);
    sheenGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.12);

    sheen.connect(sheenGain);
    sheenGain.connect(ctx.destination);
    sheen.start(now + 0.04);
    sheen.stop(now + 0.125);
    return;
  }

  // Deep flame roar (emulating fire.wav)
  const noiseBuffer = getFlameNoiseBuffer(ctx);

  // Layer 1: Low resonant roar (160 -> 560 -> 130 Hz) + 130 Hz body peak
  const roar = ctx.createBufferSource();
  roar.buffer = noiseBuffer;

  const roarLp = ctx.createBiquadFilter();
  roarLp.type = "lowpass";
  roarLp.Q.setValueAtTime(2.2, now);
  roarLp.frequency.setValueAtTime(160, now);
  roarLp.frequency.exponentialRampToValueAtTime(560, now + 0.19);
  roarLp.frequency.exponentialRampToValueAtTime(130, now + 0.85);

  const roarBody = ctx.createBiquadFilter();
  roarBody.type = "peaking";
  roarBody.frequency.setValueAtTime(130, now);
  roarBody.Q.setValueAtTime(1.5, now);
  roarBody.gain.setValueAtTime(7, now);

  const roarGain = ctx.createGain();
  roarGain.gain.setValueAtTime(0.001, now);
  roarGain.gain.linearRampToValueAtTime(0.32, now + 0.19);
  roarGain.gain.exponentialRampToValueAtTime(0.14, now + 0.45);
  roarGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.86);

  roar.connect(roarLp);
  roarLp.connect(roarBody);
  roarBody.connect(roarGain);
  roarGain.connect(ctx.destination);
  roar.start(now);
  roar.stop(now + 0.88);

  // Layer 2: Mid flame whoosh (260 -> 820 -> 210 Hz)
  const whoosh = ctx.createBufferSource();
  whoosh.buffer = noiseBuffer;

  const whooshBp = ctx.createBiquadFilter();
  whooshBp.type = "bandpass";
  whooshBp.Q.setValueAtTime(1.1, now);
  whooshBp.frequency.setValueAtTime(260, now);
  whooshBp.frequency.exponentialRampToValueAtTime(820, now + 0.2);
  whooshBp.frequency.exponentialRampToValueAtTime(210, now + 0.76);

  const whooshGain = ctx.createGain();
  whooshGain.gain.setValueAtTime(0.001, now);
  whooshGain.gain.linearRampToValueAtTime(0.14, now + 0.2);
  whooshGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.78);

  whoosh.connect(whooshBp);
  whooshBp.connect(whooshGain);
  whooshGain.connect(ctx.destination);
  whoosh.start(now);
  whoosh.stop(now + 0.8);
}

/**
 * Plays the compressed original Triumph clip (`success.mp3`).
 */
export function playShamanTriumphSound(enabled: boolean): void {
  if (!enabled || typeof Audio === "undefined") return;
  if (!cachedSuccessAudio) {
    cachedSuccessAudio = new Audio(successSoundUrl);
  }
  cachedSuccessAudio.currentTime = 0;
  void cachedSuccessAudio.play().catch(() => {});
}
