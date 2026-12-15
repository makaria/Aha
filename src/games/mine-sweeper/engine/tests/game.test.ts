import { describe, expect, it } from "vite-plus/test";
import {
  createMineSweeperGame,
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

    const search = stateToSearch(retried);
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
});
