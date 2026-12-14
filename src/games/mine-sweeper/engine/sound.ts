import { playTone } from "@/lib/audio";

export function playRevealSound(): void {
  playTone(520, 0.045, "triangle", 0.06);
}

export function playChordSound(): void {
  playTone(620, 0.05, "triangle", 0.07);
  playTone(780, 0.06, "triangle", 0.05, 0.025);
}

export function playFlagSound(placed: boolean): void {
  playTone(placed ? 740 : 440, 0.05, "sine", 0.06);
}

export function playWinSound(): void {
  playTone(523.25, 0.12, "triangle", 0.08, 0);
  playTone(659.25, 0.12, "triangle", 0.08, 0.09);
  playTone(783.99, 0.16, "triangle", 0.09, 0.18);
  playTone(1046.5, 0.28, "triangle", 0.09, 0.28);
}

export function playBoomSound(): void {
  playTone(150, 0.22, "sawtooth", 0.09, 0);
  playTone(85, 0.28, "triangle", 0.1, 0.06);
}
