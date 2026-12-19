import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { countLitTotems } from "./board";
import { getAffectedIndices } from "./topology";
import type { LavaFountainState, TotemBoardConfig } from "./types";

type TopologyWordKey =
  | "game.lavaFountain.board.topologyWord.cross"
  | "game.lavaFountain.board.topologyWord.diagonal"
  | "game.lavaFountain.board.topologyWord.burst";

const TOPOLOGY_WORD_KEY: Record<TotemBoardConfig["topology"], TopologyWordKey> = {
  cross: "game.lavaFountain.board.topologyWord.cross",
  diagonal: "game.lavaFountain.board.topologyWord.diagonal",
  burst: "game.lavaFountain.board.topologyWord.burst",
};

export function describeTotemCellName(
  index: number,
  cols: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const row = Math.floor(index / cols) + 1;
  const col = (index % cols) + 1;
  return translate.t("game.lavaFountain.board.cellPosition", { row, col });
}

/** Neutral readback of the visible board (fire/water per cell), tile by tile, row by row. */
export function summarizeTotemBoard(
  state: LavaFountainState,
  translate: Translate = getEnglishTranslator(),
): string {
  const { rows, cols, topology, wrap } = state.config;
  const lit = countLitTotems(state.board);
  const parts: string[] = [
    translate.t("game.lavaFountain.board.summary.head", {
      title: translate.t("game.lavaFountain.meta.title"),
      rows,
      cols,
      topo: translate.t(TOPOLOGY_WORD_KEY[topology]),
      wrap: wrap ? translate.t("game.lavaFountain.board.summary.wrap") : "",
    }),
    translate.t("game.lavaFountain.board.summary.counts", {
      lit,
      water: state.board.length - lit,
    }),
    translate.t("game.lavaFountain.board.summary.orientation"),
  ];
  for (let r = 0; r < rows; r++) {
    const cells: string[] = [];
    for (let c = 0; c < cols; c++) {
      cells.push(
        state.board[r * cols + c] === 1
          ? translate.t("game.lavaFountain.board.word.fire")
          : translate.t("game.lavaFountain.board.word.water"),
      );
    }
    parts.push(
      translate.t("game.lavaFountain.board.summary.row", { row: r + 1, cells: cells.join(", ") }),
    );
  }
  return parts.join(" ");
}

/** Neutral description of which cells a press toggles, for the footprint preview. */
export function describeTotemFootprint(
  index: number,
  config: TotemBoardConfig,
  translate: Translate = getEnglishTranslator(),
): string {
  const affected = getAffectedIndices(index, config);
  const names = affected.map((i) => describeTotemCellName(i, config.cols, translate));
  return translate.t("game.lavaFountain.board.footprint", {
    cell: describeTotemCellName(index, config.cols, translate),
    count: names.length,
    names: names.join(", "),
  });
}

/**
 * Per-press consequence announcement: pressed cell, which totems flipped and their new state,
 * and the resulting fire count / win state. Reports only observable board state.
 */
export function buildTotemPressAnnouncement(
  prev: LavaFountainState,
  next: LavaFountainState,
  index: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const cols = next.config.cols;
  const parts: string[] = [
    translate.t("game.lavaFountain.announce.pressed", {
      cell: describeTotemCellName(index, cols, translate),
    }),
  ];
  const changed: string[] = [];
  for (let i = 0; i < next.board.length; i++) {
    if (prev.board[i] !== next.board[i]) {
      changed.push(
        translate.t("game.lavaFountain.announce.cellNow", {
          cell: describeTotemCellName(i, cols, translate),
          state:
            next.board[i] === 1
              ? translate.t("game.lavaFountain.board.word.fire")
              : translate.t("game.lavaFountain.board.word.water"),
        }),
      );
    }
  }
  if (changed.length > 0) {
    parts.push(
      translate.t(
        changed.length === 1
          ? "game.lavaFountain.announce.toggledOne"
          : "game.lavaFountain.announce.toggledOther",
        { count: changed.length, list: changed.join("; ") },
      ),
    );
  }
  const lit = countLitTotems(next.board);
  if (next.status === "won" && next.mode !== "forge") {
    parts.push(translate.t("game.lavaFountain.announce.allCalmed", { moves: next.cursor }));
  } else {
    parts.push(
      translate.t(
        lit === 1
          ? "game.lavaFountain.announce.fireRemainingOne"
          : "game.lavaFountain.announce.fireRemainingOther",
        { count: lit },
      ),
    );
  }
  return parts.join(" ");
}

/** Coordinates of a GF(2) optimal solution's presses. */
export function describeTotemHintSolution(
  solution: readonly number[],
  cols: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const presses: number[] = [];
  for (let i = 0; i < solution.length; i++) {
    if (solution[i] === 1) presses.push(i);
  }
  if (presses.length === 0) return translate.t("game.lavaFountain.announce.hintNoPress");
  return translate.t("game.lavaFountain.announce.hintPress", {
    cells: presses.map((i) => describeTotemCellName(i, cols, translate)).join(", "),
  });
}
