import { getAudioContext, playTone } from "@/lib/audio";

export function playBlockSound() {
  playTone(320, 0.08, "triangle", 0.07);
}

export function playWinSound() {
  playTone(523.25, 0.12, "triangle", 0.08, 0);
  playTone(659.25, 0.12, "triangle", 0.08, 0.09);
  playTone(783.99, 0.22, "triangle", 0.09, 0.18);
}

/**
 * Cheerful synthesized cat "miao~" when Neko escapes to freedom!
 */
export function playMeowSound() {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const harmonic = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = "triangle";
  harmonic.type = "sine";

  // Pitch contour: bright upward chirp then soft downward tail ("mi-a-ow~")
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(880, now + 0.12);
  osc.frequency.exponentialRampToValueAtTime(740, now + 0.26);
  osc.frequency.exponentialRampToValueAtTime(590, now + 0.42);

  harmonic.frequency.setValueAtTime(1040, now);
  harmonic.frequency.exponentialRampToValueAtTime(1760, now + 0.12);
  harmonic.frequency.exponentialRampToValueAtTime(1480, now + 0.26);
  harmonic.frequency.exponentialRampToValueAtTime(1180, now + 0.42);

  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1100, now);
  filter.frequency.exponentialRampToValueAtTime(1600, now + 0.14);
  filter.frequency.exponentialRampToValueAtTime(950, now + 0.42);
  filter.Q.setValueAtTime(2.2, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.11, now + 0.04);
  gain.gain.setValueAtTime(0.1, now + 0.2);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

  const harmonicGain = ctx.createGain();
  harmonicGain.gain.setValueAtTime(0.35, now);

  osc.connect(filter);
  harmonic.connect(harmonicGain);
  harmonicGain.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  harmonic.start(now);
  osc.stop(now + 0.48);
  harmonic.stop(now + 0.48);
}
