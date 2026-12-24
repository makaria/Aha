import { useCallback, useState } from "react";

export interface BoardFocusRequest {
  idx: number;
  nonce: number;
}

/**
 * Nonce-keyed cell focus request for roving-tabindex game boards (`J`/`K` shortcuts).
 */
export function useBoardFocusRequest() {
  const [focusRequest, setFocusRequest] = useState<BoardFocusRequest | null>(null);
  const requestFocus = useCallback((idx: number) => {
    setFocusRequest((prev) => ({ idx, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);
  return { focusRequest, requestFocus };
}
