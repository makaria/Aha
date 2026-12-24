import { describe, expect, it } from "vite-plus/test";
import {
  computeMineSweeperHint,
  createMineSweeperGame,
  encodeMineSweeperReplay,
  formatActionLabel,
  restoreMineSweeperHistoryEntry,
  revealCell,
  toIndex,
} from "../index";

describe("Mine Sweeper controller & a11y helpers", () => {
  it("computes center opening hint for ready boards", () => {
    const ready = createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true });
    const hint = computeMineSweeperHint(ready);
    expect(hint).not.toBeNull();
    expect(hint!.cellIdx).toBe(toIndex(4, 4, 9));
    expect(hint!.action).toBe("reveal");
  });

  it("restores history entries from replay code or falls back to seed + firstClickIdx", () => {
    const played = revealCell(
      createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true }),
      toIndex(4, 4, 9),
    );
    const replayEntry = {
      id: 1,
      playedAt: 1000,
      seed: played.seed,
      preset: played.preset,
      rows: played.rows,
      cols: played.cols,
      mines: played.minesCount,
      noGuess: played.noGuess,
      outcome: "win" as const,
      elapsedMs: 4321,
      threeBv: played.threeBv,
      clicks: played.clicks,
      firstClickIdx: played.firstClickIdx,
      g: encodeMineSweeperReplay(played),
    };
    const fromReplay = restoreMineSweeperHistoryEntry(replayEntry);
    expect(fromReplay.fromReplay).toBe(true);
    expect(fromReplay.state.elapsedMs).toBe(4321);
    expect(fromReplay.state.cursor).toBe(0);

    const fallback = restoreMineSweeperHistoryEntry({ ...replayEntry, g: "AAAA" });
    expect(fallback.fromReplay).toBe(false);
    expect(fallback.state.firstClickIdx).toBe(played.firstClickIdx);
  });

  it("formats action labels in English", () => {
    expect(formatActionLabel({ kind: "flag", idx: 0, revealedDelta: 0 }, 9)).toBe("Flagged R1, C1");
    expect(formatActionLabel({ kind: "reveal", idx: 10, revealedDelta: 4 }, 9)).toContain("R2, C2");
  });
});
