import { playTone } from "@/lib/audio";
import meowSoundUrl from "../assets/meow.mp3";

let cachedMeowAudio: HTMLAudioElement | null = null;

export function playBlockSound() {
  playTone(320, 0.08, "triangle", 0.07);
}

export function playWinSound() {
  playTone(523.25, 0.12, "triangle", 0.08, 0);
  playTone(659.25, 0.12, "triangle", 0.08, 0.09);
  playTone(783.99, 0.22, "triangle", 0.09, 0.18);
}

/**
 * Plays the soft cartoon cat "meow" clip (`meow.mp3`) when Neko escapes to freedom.
 */
export function playMeowSound() {
  if (typeof Audio === "undefined") return;
  if (!cachedMeowAudio) {
    cachedMeowAudio = new Audio(meowSoundUrl);
  }
  cachedMeowAudio.currentTime = 0;
  void cachedMeowAudio.play().catch(() => {});
}
