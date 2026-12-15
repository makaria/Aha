import { useCallback, useEffect, useRef, useState } from "react";
import type {
  NativeShareData,
  ShareMode,
  ShareOutcome,
  UseClipboardShareOptions,
} from "./useClipboardShare.types";

export type { NativeShareData, ShareMode, ShareOutcome, UseClipboardShareOptions };

const HTTP_URL_RE = /^https?:\/\//i;

/**
 * Splits a string or structured payload into `navigator.share` data and plain-text clipboard fallback.
 * Non-HTTP URLs (e.g. `file://` in offline HTML) are kept in `clipboardText` but omitted from `shareData.url`.
 */
export function parseSharePayload(raw: string | NativeShareData): {
  shareData: ShareData;
  clipboardText: string;
} {
  if (typeof raw === "string") {
    const lines = raw.split("\n");
    const lastLine = lines[lines.length - 1]?.trim() ?? "";
    if (HTTP_URL_RE.test(lastLine)) {
      const text = lines.slice(0, -1).join("\n").trim();
      return {
        shareData: text ? { text, url: lastLine } : { url: lastLine },
        clipboardText: raw,
      };
    }
    return {
      shareData: { text: raw },
      clipboardText: raw,
    };
  }

  const clipboardText = [raw.text, raw.url].filter(Boolean).join("\n").trim();
  const shareData: ShareData = {};
  if (raw.title) shareData.title = raw.title;
  if (raw.text) shareData.text = raw.text;
  if (raw.url && HTTP_URL_RE.test(raw.url)) {
    shareData.url = raw.url;
  }
  return { shareData, clipboardText };
}

/**
 * Invokes `navigator.share` when `preferNativeShare` is enabled and supported,
 * falling back to `navigator.clipboard.writeText` (except on user `AbortError`).
 */
export async function shareOrCopyText(
  raw: string | NativeShareData,
  preferNativeShare: boolean,
): Promise<ShareOutcome> {
  const { shareData, clipboardText } = parseSharePayload(raw);

  if (
    preferNativeShare &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    try {
      if (typeof navigator.canShare !== "function" || navigator.canShare(shareData)) {
        await navigator.share(shareData);
        return "shared";
      }
    } catch (err) {
      if ((err as { name?: string } | null)?.name === "AbortError") {
        return "aborted";
      }
    }
  }

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(clipboardText);
      return "copied";
    }
  } catch {
    // Clipboard unavailable
  }
  return "failed";
}

/**
 * Shared share/clipboard hook with optional Web Share API (`navigator.share`) and timed "Copied!" feedback.
 */
export function useClipboardShare<TMode extends string>(
  formatText: (mode: TMode) => string | NativeShareData,
  options: number | UseClipboardShareOptions = {},
) {
  const resolved = typeof options === "number" ? { resetMs: options } : options;
  const resetMs = resolved.resetMs ?? 1800;
  const preferNativeShare = resolved.preferNativeShare ?? false;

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
      const outcome = await shareOrCopyText(formatRef.current(mode), preferNativeShare);
      if (outcome === "copied") {
        setCopiedMode(mode);
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setCopiedMode(null), resetMs);
      }
    },
    [preferNativeShare, resetMs],
  );

  return { copiedMode, copyShare };
}
