export interface UseGameTimerOptions {
  /** Whether the stopwatch should actively accumulate time. */
  running: boolean;
  /** Automatically pause when `document.hidden` becomes true (default: true). */
  pauseOnHidden?: boolean;
}

export interface UseGameTimerHandle {
  /** Returns total accumulated elapsed milliseconds up to now. */
  getElapsedMs: () => number;
  /** Resets accumulated elapsed milliseconds to 0 (and restarts start timestamp if `restart` is true). */
  reset: (restart?: boolean) => void;
}
