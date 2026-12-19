import { describe, expect, it } from "vite-plus/test";
import {
  computeBoardHint,
  computeEscapeField,
  computeWhatIfPreview,
  createChatNoirGame,
  fromIndex,
  hexDistance,
  playTurn,
  toIndex,
  traceCatThought,
} from "../index";

describe("chat-noir analysis", () => {
  it("computes what-if previews and board hints in-process", () => {
    const state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "normal", seed: 555 });
    const field = computeEscapeField(state.rows, state.cols, state.blocked);
    const hint = computeBoardHint(state, field);
    expect(hint).not.toBeNull();
    expect(state.blocked[hint!]).toBe(0);

    // Hovering on the cat returns null; hovering on an open cell returns a valid preview.
    expect(computeWhatIfPreview(state, state.cat)).toBeNull();
    const preview = computeWhatIfPreview(state, fromIndex(hint!, state.cols));
    expect(preview).not.toBeNull();
    expect(preview?.hoverIdx).toBe(hint);
  });

  it("picks the immediate 1-move winning block when one gap remains", () => {
    const rows = 7;
    const cols = 7;
    const blocked = new Uint8Array(rows * cols);
    const cat = { x: 3, y: 3 };
    let gapIdx = -1;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (hexDistance(cat, { x, y }) === 2) {
          const idx = toIndex(x, y, cols);
          if (gapIdx === -1) gapIdx = idx;
          else blocked[idx] = 1;
        }
      }
    }

    const base = createChatNoirGame({ rows, cols, difficulty: "hard", seed: 100 });
    const state = { ...base, cat, initialBlocked: blocked.slice(), blocked: blocked.slice() };
    const field = computeEscapeField(rows, cols, state.blocked);

    const hint = computeBoardHint(state, field);
    expect(hint).not.toBeNull();
    const coord = fromIndex(hint!, cols);
    expect(playTurn(state, coord.x, coord.y).status).toBe("win");
  });

  it("blocks an immediate single-exit border escape", () => {
    const rows = 7;
    const cols = 7;
    const blocked = new Uint8Array(rows * cols);
    // Cat at (1, 1): only open border neighbor is (0, 1) — all other neighbors are blocked or non-border.
    // On odd row y=1, neighbors of (1,1) are: (2,0), (2,1), (2,2), (1,2), (0,1), (1,0).
    // Block (1,0) and (2,0) so (0,1) is the sole border exit.
    blocked[toIndex(1, 0, cols)] = 1;
    blocked[toIndex(2, 0, cols)] = 1;

    const base = createChatNoirGame({ rows, cols, difficulty: "normal", seed: 101 });
    const state = {
      ...base,
      cat: { x: 1, y: 1 },
      initialBlocked: blocked.slice(),
      blocked: blocked.slice(),
    };
    const field = computeEscapeField(rows, cols, state.blocked);
    const hint = computeBoardHint(state, field);

    expect(hint).toBe(toIndex(0, 1, cols));
  });

  it("blocks a 2-exit border fork before the cat steps into it", () => {
    const rows = 7;
    const cols = 7;
    const blocked = new Uint8Array(rows * cols);
    const cat = { x: 2, y: 2 };
    // Surround cat except toward (1,1) (which has 2 open border exits: (1,0) and (0,1)) and (3,2).
    // Even row y=2 neighbors of (2,2): (2,1), (3,2), (2,3), (1,3), (1,2), (1,1).
    blocked[toIndex(2, 1, cols)] = 1;
    blocked[toIndex(3, 2, cols)] = 1;
    blocked[toIndex(2, 3, cols)] = 1;
    blocked[toIndex(1, 3, cols)] = 1;
    blocked[toIndex(1, 2, cols)] = 1;
    // Also block (2,0) so (1,1)'s open border exits are (1,0) and (0,1).
    blocked[toIndex(2, 0, cols)] = 1;

    const base = createChatNoirGame({ rows, cols, difficulty: "normal", seed: 102 });
    const state = { ...base, cat, initialBlocked: blocked.slice(), blocked: blocked.slice() };
    const field = computeEscapeField(rows, cols, state.blocked);
    const hint = computeBoardHint(state, field);

    expect(hint).toBe(toIndex(1, 1, cols));
  });

  it("wins >= 80% of 11x11 Normal boards when following Hint every turn", () => {
    let wins = 0;
    let totalHints = 0;
    const startMs = performance.now();

    for (let seed = 100; seed < 120; seed++) {
      let state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "normal", seed });
      while (state.status === "playing") {
        const field = computeEscapeField(state.rows, state.cols, state.blocked);
        const hint = computeBoardHint(state, field);
        expect(hint).not.toBeNull();
        const coord = fromIndex(hint!, state.cols);
        totalHints++;
        state = playTurn(state, coord.x, coord.y);
      }
      if (state.status === "win") wins++;
    }

    const avgMs = (performance.now() - startMs) / totalHints;
    expect(wins).toBeGreaterThanOrEqual(16);
    expect(avgMs).toBeLessThan(25);
  });

  it("Hard-mode What-If Preview and traceCatThought honor prevCatIdx backtrack penalty", () => {
    let state = createChatNoirGame({ rows: 11, cols: 11, difficulty: "hard", seed: 777 });
    // Make one move so cursor === 1 and history[0].catBefore exists
    const firstOpen = state.blocked.findIndex(
      (b, idx) => b === 0 && idx !== toIndex(state.cat.x, state.cat.y, state.cols),
    );
    const firstCoord = fromIndex(firstOpen, state.cols);
    state = playTurn(state, firstCoord.x, firstCoord.y);

    const prevCatIdx = toIndex(
      state.history[0].catBefore.x,
      state.history[0].catBefore.y,
      state.cols,
    );
    const field = computeEscapeField(state.rows, state.cols, state.blocked);
    const trace = traceCatThought(
      state.cat,
      state.rows,
      state.cols,
      state.blocked,
      "hard",
      state.seed,
      state.cursor,
      field,
      prevCatIdx,
    );
    expect(trace.chosenMove).not.toBeNull();

    // What-If on any open cell should match actual playTurn's catAfter
    const targetIdx = state.blocked.findIndex(
      (b, idx) => b === 0 && idx !== toIndex(state.cat.x, state.cat.y, state.cols),
    );
    const targetCoord = fromIndex(targetIdx, state.cols);
    const preview = computeWhatIfPreview(state, targetCoord);
    const nextState = playTurn(state, targetCoord.x, targetCoord.y);
    if (nextState.status === "playing") {
      expect(preview?.nextCatIdx).toBe(toIndex(nextState.cat.x, nextState.cat.y, nextState.cols));
    }
  });
});
