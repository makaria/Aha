/**
 * Triggers a haptic pulse via the Vibration API when available (no-op otherwise). Centralizes the
 * `typeof navigator.vibrate` guard so game code can emit feedback without inlining the check.
 */
export function vibrate(ms: number): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    navigator.vibrate(ms);
  }
}
