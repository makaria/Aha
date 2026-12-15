import { playAudioClip, preloadAudioClip } from "@/lib/audio";
import fireSoundUrl from "../assets/fire.mp3";
import successSoundUrl from "../assets/success.mp3";
import waterSoundUrl from "../assets/water.mp3";

export const WATER_GAIN = 0.42;
export const FIRE_GAIN = 0.95;
export const TRIUMPH_GAIN = 0.72;

export function preloadLavaSounds(): void {
  preloadAudioClip(waterSoundUrl);
  preloadAudioClip(fireSoundUrl);
  preloadAudioClip(successSoundUrl);
}

/**
 * Plays the original water/fire SFX clip via Web Audio (`AudioBufferSourceNode`)
 * with balanced gains and zero OS media-control registration.
 */
export function playTotemToggleSound(wasFire: boolean, enabled: boolean): void {
  if (!enabled) return;
  playAudioClip(wasFire ? waterSoundUrl : fireSoundUrl, wasFire ? WATER_GAIN : FIRE_GAIN);
}

/**
 * Plays the trimmed original Triumph clip (`success.mp3`) via Web Audio.
 */
export function playShamanTriumphSound(enabled: boolean): void {
  if (!enabled) return;
  playAudioClip(successSoundUrl, TRIUMPH_GAIN);
}
