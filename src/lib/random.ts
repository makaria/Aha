/**
 * Non-mutating Fisher–Yates shuffle. Optionally returns only the first `count` items.
 */
export function shuffle<T>(
  items: readonly T[],
  count: number = items.length,
  rng: () => number = Math.random,
): T[] {
  const copy = items.slice();
  const limit = Math.max(0, Math.min(count, copy.length));
  const result: T[] = [];

  for (let remaining = copy.length; remaining > 0 && result.length < limit; remaining--) {
    const idx = Math.floor(rng() * remaining);
    const chosen = copy[idx];
    copy[idx] = copy[remaining - 1];
    result.push(chosen);
  }

  return result;
}

export function sample<T>(items: readonly T[], rng: () => number = Math.random): T | undefined {
  if (items.length === 0) return undefined;
  return items[Math.floor(rng() * items.length)];
}

export function combinations<T>(items: readonly T[], size: number): T[][] {
  if (size <= 0) return [[]];
  if (size > items.length) return [];

  const result: T[][] = [];
  const current: T[] = [];

  const backtrack = (start: number) => {
    if (current.length === size) {
      result.push(current.slice());
      return;
    }
    const maxStart = items.length - (size - current.length);
    for (let i = start; i <= maxStart; i++) {
      current.push(items[i]);
      backtrack(i + 1);
      current.pop();
    }
  };

  backtrack(0);
  return result;
}

export function permutations<T>(items: readonly T[], size: number = items.length): T[][] {
  if (size <= 0) return [[]];
  if (size > items.length) return [];

  const result: T[][] = [];
  const current: T[] = [];
  const used = Array.from({ length: items.length }, () => false);

  const backtrack = () => {
    if (current.length === size) {
      result.push(current.slice());
      return;
    }
    for (let i = 0; i < items.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      current.push(items[i]);
      backtrack();
      current.pop();
      used[i] = false;
    }
  };

  backtrack();
  return result;
}
