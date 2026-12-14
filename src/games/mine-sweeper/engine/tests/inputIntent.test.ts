import { describe, expect, it } from "vite-plus/test";
import { resolveFlagIntent, resolveTapIntent } from "../index";
import type { MineSweeperState } from "../types";

type CellView = Pick<MineSweeperState, "status" | "revealed" | "flagged" | "counts">;

function view(partial: Partial<CellView>): CellView {
  return {
    status: "playing",
    revealed: new Uint8Array([0, 0, 1, 1]),
    flagged: new Uint8Array([0, 0, 0, 0]),
    counts: new Uint8Array([0, 0, 2, 0]),
    ...partial,
  };
}

describe("mine-sweeper input intent", () => {
  it("maps a tap to reveal, flag, chord, or nothing", () => {
    // covered, unflagged → reveal
    expect(resolveTapIntent(view({}), "reveal", 0)).toBe("reveal");
    // covered, flagged → nothing (never reveal a flag)
    expect(
      resolveTapIntent(view({ flagged: new Uint8Array([0, 1, 0, 0]) }), "reveal", 1),
    ).toBeNull();
    // covered → flag (toggle) in flag mode
    expect(resolveTapIntent(view({}), "flag", 0)).toBe("flag");
    // revealed numbered → chord
    expect(resolveTapIntent(view({}), "reveal", 2)).toBe("chord");
    // revealed zero → nothing
    expect(resolveTapIntent(view({}), "reveal", 3)).toBeNull();
  });

  it("guards taps once the game is over", () => {
    expect(resolveTapIntent(view({ status: "win" }), "reveal", 0)).toBeNull();
    expect(resolveTapIntent(view({ status: "lose" }), "flag", 0)).toBeNull();
  });

  it("only flags covered cells before game over", () => {
    expect(resolveFlagIntent({ status: "playing", revealed: new Uint8Array([0, 1]) }, 0)).toBe(
      true,
    );
    expect(resolveFlagIntent({ status: "playing", revealed: new Uint8Array([0, 1]) }, 1)).toBe(
      false,
    );
    expect(resolveFlagIntent({ status: "lose", revealed: new Uint8Array([0, 1]) }, 0)).toBe(false);
  });
});
