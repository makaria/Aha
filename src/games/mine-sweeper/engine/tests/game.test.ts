import { describe, expect, it } from "vite-plus/test";
import {
  chordCell,
  createMineSweeperGame,
  formatActionLabel,
  formatMineSweeperShareMeta,
  gameFromSearch,
  revealCell,
  retrySameBoard,
  seekStep,
  stateToSearch,
  toggleFlag,
  toIndex,
} from "../index";

describe("Mine Sweeper game lifecycle & serialization", () => {
  it("diagnoses logical miss vs forced guess on loss and supports retrySameBoard + URL roundtrip", () => {
    const base = createMineSweeperGame({ preset: "beginner", seed: 555555, noGuess: true });
    const opened = revealCell(base, toIndex(4, 4, base.cols));
    expect(opened.status).toBe("playing");

    // Deliberately click a mine while safe moves exist -> logical miss!
    let mineIdx = -1;
    for (let i = 0; i < opened.mines.length; i++) {
      if (opened.mines[i] === 1) {
        mineIdx = i;
        break;
      }
    }
    const lost = revealCell(opened, mineIdx);
    expect(lost.status).toBe("lose");
    expect(lost.lossDiagnosis?.wasLogicalMiss).toBe(true);

    const retried = retrySameBoard(lost);
    expect(retried.status).toBe("playing");
    expect(retried.seed).toBe(lost.seed);
    expect(retried.firstClickIdx).toBe(lost.firstClickIdx);

    const liveSearch = stateToSearch(retried);
    expect(liveSearch.f).toBeUndefined();

    const search = stateToSearch(retried, { includeReplay: true });
    const restored = gameFromSearch(search);
    expect(restored.seed).toBe(retried.seed);
    expect(restored.firstClickIdx).toBe(retried.firstClickIdx);

    const readyMeta = formatMineSweeperShareMeta(base);
    expect(readyMeta.title).toContain("Beginner");
    expect(readyMeta.title).toContain("New Game");

    const loseMeta = formatMineSweeperShareMeta({ ...lost, elapsedMs: 12340 });
    expect(loseMeta.title).toContain("Failed at 12.34s");
    expect(loseMeta.description).toContain("No-Guess");
  });

  it("preserves elapsedMs across seekStep scrubbing and clears it only when branching", () => {
    const base = createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true });
    const opened = revealCell(base, toIndex(4, 4, base.cols));
    const hiddenIdx = opened.revealed.findIndex((v) => v === 0);
    const flagged = toggleFlag(opened, hiddenIdx);
    const stamped = { ...flagged, elapsedMs: 9876 };

    const scrubbedBack = seekStep(stamped, 1);
    expect(scrubbedBack.elapsedMs).toBe(9876);

    const scrubbedForward = seekStep(scrubbedBack, 2);
    expect(scrubbedForward.elapsedMs).toBe(9876);

    const otherHiddenIdx = scrubbedBack.revealed.findIndex((v, i) => v === 0 && i !== hiddenIdx);
    const branched = toggleFlag(scrubbedBack, otherHiddenIdx);
    expect(branched.elapsedMs).toBe(0);
    expect(branched.moves).toHaveLength(2);
  });

  it("tracks lastAction across reveal, flag, unflag, chord, detonation, and seekStep", () => {
    const base = createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true });
    expect(base.lastAction).toBeNull();

    const centerIdx = toIndex(4, 4, base.cols);
    const opened = revealCell(base, centerIdx);
    expect(opened.lastAction).toEqual({
      idx: centerIdx,
      kind: "reveal",
      revealedDelta: opened.revealedCount,
    });
    expect(formatActionLabel(opened.lastAction!, opened.cols)).toContain("Revealed R5, C5");

    // Flag and unflag a hidden cell
    const hiddenIdx = opened.revealed.findIndex((v) => v === 0);
    const flagged = toggleFlag(opened, hiddenIdx);
    expect(flagged.lastAction).toEqual({ idx: hiddenIdx, kind: "flag", revealedDelta: 0 });
    expect(formatActionLabel(flagged.lastAction!, flagged.cols)).toMatch(/^Flagged R\d+, C\d+$/);

    const unflagged = toggleFlag(flagged, hiddenIdx);
    expect(unflagged.lastAction).toEqual({ idx: hiddenIdx, kind: "unflag", revealedDelta: 0 });
    expect(formatActionLabel(unflagged.lastAction!, unflagged.cols)).toMatch(
      /^Unflagged R\d+, C\d+$/,
    );

    // Seek to 0 clears lastAction; seek forward restores exact action
    const atZero = seekStep(unflagged, 0);
    expect(atZero.lastAction).toBeNull();
    const atFlag = seekStep(atZero, 2);
    expect(atFlag.lastAction).toEqual({ idx: hiddenIdx, kind: "flag", revealedDelta: 0 });

    // Find a revealed numbered cell whose adjacent mines are all flagged, then chord
    let chordTarget = -1;
    let chordState = opened;
    for (let i = 0; i < opened.counts.length; i++) {
      if (opened.revealed[i] === 1 && opened.counts[i] > 0) {
        const neighbors: number[] = [];
        const x = i % opened.cols;
        const y = Math.floor(i / opened.cols);
        for (let ny = Math.max(0, y - 1); ny <= Math.min(opened.rows - 1, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(opened.cols - 1, x + 1); nx++) {
            const nIdx = ny * opened.cols + nx;
            if (nIdx !== i) neighbors.push(nIdx);
          }
        }
        const mineNeighbors = neighbors.filter((n) => opened.mines[n] === 1);
        const hiddenSafeNeighbors = neighbors.filter(
          (n) => opened.mines[n] === 0 && opened.revealed[n] === 0,
        );
        if (mineNeighbors.length === opened.counts[i] && hiddenSafeNeighbors.length > 0) {
          for (const m of mineNeighbors) {
            chordState = toggleFlag(chordState, m);
          }
          chordTarget = i;
          break;
        }
      }
    }
    if (chordTarget >= 0) {
      const chorded = chordCell(chordState, chordTarget);
      expect(chorded.lastAction?.idx).toBe(chordTarget);
      expect(chorded.lastAction?.kind).toBe("chord");
      expect(chorded.lastAction?.revealedDelta).toBeGreaterThan(0);
      expect(formatActionLabel(chorded.lastAction!, chorded.cols)).toContain("Chorded");
    }

    // Detonation sets lastAction.kind = "reveal" on the detonated mine
    const mineIdx = opened.mines.findIndex((m) => m === 1);
    const boom = revealCell(opened, mineIdx);
    expect(boom.status).toBe("lose");
    expect(boom.lastAction).toEqual({ idx: mineIdx, kind: "reveal", revealedDelta: 1 });
  });
});
