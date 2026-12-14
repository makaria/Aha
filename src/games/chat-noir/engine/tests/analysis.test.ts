import { describe, expect, it } from "vite-plus/test";
import {
  computeBoardHint,
  computeEscapeField,
  computeWhatIfPreview,
  createChatNoirGame,
  fromIndex,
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
});
