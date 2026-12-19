import { useEffect, useState } from "react";

const CAT_REVEAL_MS = 600;

export interface CatRevealState {
  readonly key: number;
  readonly progress: number;
}

/** Cat fade-in progress driven by `catRevealKey` (Canvas renderer). */
export function useCatReveal(catRevealKey: number, reduceMotion: boolean): CatRevealState {
  const [catReveal, setCatReveal] = useState<CatRevealState>({
    key: catRevealKey,
    progress: 1,
  });
  if (catReveal.key !== catRevealKey) {
    setCatReveal({
      key: catRevealKey,
      progress: catRevealKey > 0 && !reduceMotion ? 0 : 1,
    });
  }
  const catRevealId = catReveal.key;

  useEffect(() => {
    if (catRevealId <= 0) return;
    if (reduceMotion) {
      setCatReveal((prev) => (prev.key === catRevealId ? { key: prev.key, progress: 1 } : prev));
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / CAT_REVEAL_MS);
      setCatReveal((prev) => (prev.key === catRevealId ? { key: prev.key, progress: p } : prev));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [catRevealId, reduceMotion]);

  return catReveal;
}
