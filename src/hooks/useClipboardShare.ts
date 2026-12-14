import { useCallback, useEffect, useRef, useState } from "react";

export type ShareMode = "link" | "summary";

/**
 * Shared clipboard copy hook with timed "Copied!" feedback and unmount timer cleanup.
 */
export function useClipboardShare<TMode extends string>(
  formatText: (mode: TMode) => string,
  resetMs = 1800,
) {
  const [copiedMode, setCopiedMode] = useState<TMode | null>(null);
  const timerRef = useRef<number | null>(null);
  const formatRef = useRef(formatText);
  formatRef.current = formatText;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const copyShare = useCallback(
    async (mode: TMode) => {
      const text = formatRef.current(mode);
      try {
        await navigator.clipboard.writeText(text);
        setCopiedMode(mode);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setCopiedMode(null), resetMs);
      } catch {
        // Clipboard unavailable
      }
    },
    [resetMs],
  );

  return { copiedMode, copyShare };
}
