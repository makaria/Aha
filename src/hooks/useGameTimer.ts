import { useCallback, useEffect, useRef } from "react";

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

/**
 * Pure stopwatch hook driven solely by `running` and `visibilitychange`.
 * Always flushes elapsed time on pause, hide, or effect cleanup so re-renders or
 * move-count changes can never discard accumulated time.
 */
export function useGameTimer({
  running,
  pauseOnHidden = true,
}: UseGameTimerOptions): UseGameTimerHandle {
  const accumMsRef = useRef(0);
  const startMsRef = useRef<number | null>(null);
  const runningRef = useRef(running);
  runningRef.current = running;

  const flush = useCallback(() => {
    if (startMsRef.current !== null) {
      accumMsRef.current += performance.now() - startMsRef.current;
      startMsRef.current = null;
    }
  }, []);

  const startIfVisible = useCallback(() => {
    if (startMsRef.current !== null) return;
    if (pauseOnHidden && typeof document !== "undefined" && document.hidden) return;
    startMsRef.current = performance.now();
  }, [pauseOnHidden]);

  const reset = useCallback(
    (restart = false) => {
      accumMsRef.current = 0;
      startMsRef.current = null;
      if (restart) startIfVisible();
    },
    [startIfVisible],
  );

  const getElapsedMs = useCallback(() => {
    if (startMsRef.current === null) return accumMsRef.current;
    return accumMsRef.current + (performance.now() - startMsRef.current);
  }, []);

  useEffect(() => {
    if (!running) {
      flush();
      return;
    }

    startIfVisible();

    if (!pauseOnHidden || typeof document === "undefined") {
      return flush;
    }

    const onVisChange = () => {
      if (document.hidden) {
        flush();
      } else if (runningRef.current) {
        startIfVisible();
      }
    };

    document.addEventListener("visibilitychange", onVisChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisChange);
      flush();
    };
  }, [running, pauseOnHidden, flush, startIfVisible]);

  return { getElapsedMs, reset };
}
