import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/react";
import { announce } from "@/lib/announcer";

export type ShareMode = "link" | "summary";

export interface SharePayload {
  title?: string;
  text?: string;
  url?: string;
}

export interface UseShareOptions {
  resetMs?: number;
  preferNativeShare?: boolean;
}

export type ShareOutcome = "shared" | "copied" | "aborted" | "failed";

const HTTP_URL_RE = /^https?:\/\//i;

/**
 * Splits a string or structured payload into `navigator.share` data and plain-text clipboard fallback.
 * Non-HTTP URLs (e.g. `file://` in offline HTML) are kept in `clipboardText` but omitted from `shareData.url`.
 */
export function parseSharePayload(raw: string | SharePayload): {
  shareData: ShareData;
  clipboardText: string;
} {
  if (typeof raw === "string") {
    const lines = raw.split("\n");
    const lastLine = lines[lines.length - 1]?.trim() ?? "";
    if (HTTP_URL_RE.test(lastLine)) {
      const text = lines.slice(0, -1).join("\n").trim();
      // A bare URL shares as `url`; a text block that already ends with its URL keeps the
      // URL inline in `text` so share targets that only copy the text field (e.g. the macOS
      // share sheet) still retain the link, without duplicating it via a separate `url`.
      return {
        shareData: text ? { text: raw } : { url: lastLine },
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
export async function shareContent(
  raw: string | SharePayload,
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
 * Shared share hook with optional Web Share API (`navigator.share`) and timed "Copied!" feedback.
 */
export function useShare<TMode extends string>(
  formatText: (mode: TMode) => string | SharePayload,
  options: number | UseShareOptions = {},
) {
  const resolved = typeof options === "number" ? { resetMs: options } : options;
  const resetMs = resolved.resetMs ?? 1800;
  const preferNativeShare = resolved.preferNativeShare ?? false;
  const t = useT();

  const [copiedMode, setCopiedMode] = useState<TMode | null>(null);
  const timerRef = useRef<number | null>(null);
  const formatRef = useRef(formatText);
  formatRef.current = formatText;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const share = useCallback(
    async (mode: TMode) => {
      const outcome = await shareContent(formatRef.current(mode), preferNativeShare);
      if (outcome === "copied") {
        setCopiedMode(mode);
        announce(t("app.share.copiedAnnounce"));
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setCopiedMode(null), resetMs);
      } else if (outcome === "failed") {
        announce(t("app.share.failedAnnounce"));
      }
    },
    [preferNativeShare, resetMs, t],
  );

  return { copiedMode, share };
}
