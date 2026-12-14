/**
 * Deterministic 32-bit PRNG (Mulberry32).
 */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 900_000) + 100_000;
}

/**
 * Local calendar date string (YYYY-MM-DD) for Daily Challenge seeds.
 */
export function getDailyDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Deterministic numeric seed derived from a YYYY-MM-DD calendar date (with optional per-game salt).
 */
export function getDailySeed(dateStr: string = getDailyDateString(), salt?: string): number {
  const input = salt ? `${salt}:${dateStr}` : dateStr;
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 900_000) + 100_000;
}

/**
 * Computes consecutive Daily Challenge wins from a list of history entries.
 * `now` is injectable so midnight boundaries are testable.
 */
export function computeDailyStreakFromHistory(
  history: ReadonlyArray<{ outcome: "win" | "lose"; seed: number }>,
  salt?: string,
  now: Date = new Date(),
): number {
  const wonSeeds = new Set<number>();
  for (const entry of history) {
    if (entry.outcome === "win") wonSeeds.add(entry.seed);
  }

  let streak = 0;
  const cursor = new Date(now.getTime());
  for (let i = 0; i < 365; i++) {
    const seed = getDailySeed(getDailyDateString(cursor), salt);
    if (wonSeeds.has(seed)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}
