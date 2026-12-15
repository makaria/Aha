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
