export type ShareMode = "link" | "summary";

export interface NativeShareData {
  title?: string;
  text?: string;
  url?: string;
}

export interface UseClipboardShareOptions {
  resetMs?: number;
  preferNativeShare?: boolean;
}

export type ShareOutcome = "shared" | "copied" | "aborted" | "failed";
