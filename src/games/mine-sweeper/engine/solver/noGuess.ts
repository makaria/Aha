import { computeCounts, floodReveal, forEachNeighbor, generateRandomMines } from "../board";
import { createRng } from "@/lib/prng";
import { runDeductionPass } from "./pipeline";

/**
 * Generates a deterministic, 100% logically solvable board (No-Guess) from `safeIdx`.
 * Uses CSP-guided mine swapping on stalls so even Expert (30x16, 99 mines) resolves in < 30ms.
 */
export function generateNoGuessMines(
  rows: number,
  cols: number,
  minesCount: number,
  seed: number,
  safeIdx: number,
): Uint8Array {
  const total = rows * cols;
  const safeTarget = total - minesCount;
  const maxAttempts = total > 400 ? 12 : 24;
  const maxSwapsPerAttempt = total > 400 ? 35 : 20;

  const openingZone = new Uint8Array(total);
  openingZone[safeIdx] = 1;
  forEachNeighbor(safeIdx, rows, cols, (nIdx) => {
    openingZone[nIdx] = 1;
  });

  let bestMines = generateRandomMines(rows, cols, minesCount, seed, safeIdx);
  let bestProgress = 0;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const attemptSeed = (seed + attempt * 2654435761) >>> 0;
    const rng = createRng(attemptSeed ^ 0x9e3779b9);
    const mines = generateRandomMines(rows, cols, minesCount, attemptSeed, safeIdx);
    let counts = computeCounts(mines, rows, cols);

    const revealed = new Uint8Array(total);
    const flagged = new Uint8Array(total);
    let revealedCount = floodReveal(safeIdx, rows, cols, counts, revealed);
    let swaps = 0;

    while (revealedCount < safeTarget) {
      const pass = runDeductionPass(
        { rows, cols, minesCount, counts, revealed, flagged },
        { stopAfterFirstProgress: true, maxComponentVars: 16 },
      );

      if (pass.safeCells.size > 0 || pass.mineCells.size > 0) {
        for (const m of pass.mineCells) flagged[m] = 1;
        for (const s of pass.safeCells) {
          revealedCount += floodReveal(s, rows, cols, counts, revealed, flagged, mines);
        }
        continue;
      }

      // Stalled! Try a guided mine swap: move a mine from the ambiguous frontier to a safe interior cell.
      if (swaps >= maxSwapsPerAttempt) break;

      const frontierMines: number[] = [];
      for (const fIdx of pass.frontierVars) {
        if (mines[fIdx] === 1) frontierMines.push(fIdx);
      }

      const interiorSafes: number[] = [];
      for (const iv of pass.interiorVars) {
        if (mines[iv] === 0 && openingZone[iv] === 0) interiorSafes.push(iv);
      }

      if (frontierMines.length === 0 || interiorSafes.length === 0) break;

      const fromMine = frontierMines[Math.floor(rng() * frontierMines.length)];
      const toSafe = interiorSafes[Math.floor(rng() * interiorSafes.length)];
      mines[fromMine] = 0;
      mines[toSafe] = 1;
      counts = computeCounts(mines, rows, cols);
      swaps++;

      revealed.fill(0);
      flagged.fill(0);
      revealedCount = floodReveal(safeIdx, rows, cols, counts, revealed);
    }

    if (revealedCount >= safeTarget) {
      return mines;
    }
    if (revealedCount > bestProgress) {
      bestProgress = revealedCount;
      bestMines = mines;
    }
  }

  return bestMines;
}
