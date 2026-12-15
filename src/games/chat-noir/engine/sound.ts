import { playAudioClip, playTone, preloadAudioClip } from "@/lib/audio";
import meowSoundUrl from "../assets/meow.mp3";

export function preloadChatNoirSounds(): void {
  preloadAudioClip(meowSoundUrl);
}

export function playBlockSound() {
  playTone(320, 0.08, "triangle", 0.07);
}

export function playWinSound() {
  playTone(523.25, 0.12, "triangle", 0.08, 0);
  playTone(659.25, 0.12, "triangle", 0.08, 0.09);
  playTone(783.99, 0.22, "triangle", 0.09, 0.18);
}

/**
 * Plays the soft cartoon cat "meow" clip (`meow.mp3`) via Web Audio
 * (`AudioBufferSourceNode`) so it never triggers OS media controls.
 */
export function playMeowSound() {
  playAudioClip(meowSoundUrl, 1);
}
