import { describe, expect, it } from "vite-plus/test";
import { createMineSweeperGame, revealCell, seekStep, toggleFlag, toIndex } from "../../engine";
import {
  computeBoardStepTransition,
  createBoardStepSnapshot,
  createInitialBoardStepTransition,
} from "./boardAnimation";

describe("boardAnimation step transitions", () => {
  it("tracks forward reveal delays, flag, unflag, detonation, backward scrub, and board switch", () => {
    const base = createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true });
    const init = createInitialBoardStepTransition(base);
    expect(init.isForwardStep).toBe(false);
    expect(init.actionIdx).toBe(-1);
    expect(init.actionKind).toBeNull();

    // Step 0 -> 1: opening reveal should animate even though generated flips false -> true
    const centerIdx = toIndex(4, 4, base.cols);
    const step1 = revealCell(base, centerIdx);
    const t1 = computeBoardStepTransition(createBoardStepSnapshot(base), step1, 1);
    expect(t1.isForwardStep).toBe(true);
    expect(t1.actionIdx).toBe(centerIdx);
    expect(t1.actionKind).toBe("reveal");
    expect(t1.revealedDelays.get(centerIdx)).toBe(0);
    expect(t1.revealedDelays.size).toBe(step1.revealedCount);

    // Step 1 -> 2: flag
    const hiddenIdx = step1.revealed.findIndex((v) => v === 0);
    const step2 = toggleFlag(step1, hiddenIdx);
    const t2 = computeBoardStepTransition(createBoardStepSnapshot(step1), step2, 2);
    expect(t2.isForwardStep).toBe(true);
    expect(t2.actionIdx).toBe(hiddenIdx);
    expect(t2.actionKind).toBe("flag");
    expect(t2.newlyFlagged.has(hiddenIdx)).toBe(true);
    expect(t2.newlyUnflagged.size).toBe(0);

    // Step 2 -> 3: unflag
    const step3 = toggleFlag(step2, hiddenIdx);
    const t3 = computeBoardStepTransition(createBoardStepSnapshot(step2), step3, 3);
    expect(t3.isForwardStep).toBe(true);
    expect(t3.actionIdx).toBe(hiddenIdx);
    expect(t3.actionKind).toBe("unflag");
    expect(t3.newlyUnflagged.has(hiddenIdx)).toBe(true);
    expect(t3.newlyFlagged.size).toBe(0);

    // Step 3 -> 4: detonation
    const mineIdx = step3.mines.findIndex((m) => m === 1);
    const step4 = revealCell(step3, mineIdx);
    const t4 = computeBoardStepTransition(createBoardStepSnapshot(step3), step4, 4);
    expect(t4.isForwardStep).toBe(true);
    expect(t4.justExplodedIdx).toBe(mineIdx);

    // Backward scrub (4 -> 2): no forward diff, but actionIdx/actionKind reflect step 2
    const back2 = seekStep(step4, 2);
    const tBack = computeBoardStepTransition(createBoardStepSnapshot(step4), back2, 5);
    expect(tBack.isForwardStep).toBe(false);
    expect(tBack.revealedDelays.size).toBe(0);
    expect(tBack.newlyFlagged.size).toBe(0);
    expect(tBack.newlyUnflagged.size).toBe(0);
    expect(tBack.actionIdx).toBe(hiddenIdx);
    expect(tBack.actionKind).toBe("flag");

    // Board switch: no forward diff
    const other = createMineSweeperGame({ preset: "beginner", seed: 654321, noGuess: true });
    const tOther = computeBoardStepTransition(createBoardStepSnapshot(step4), other, 6);
    expect(tOther.isForwardStep).toBe(false);
    expect(tOther.actionIdx).toBe(-1);
  });
});
