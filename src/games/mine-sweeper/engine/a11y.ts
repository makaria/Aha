import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import type { MineSweeperAction, MineSweeperActionKind, MineSweeperState } from "./types";

const MAX_LISTED_REVEALS = 12;

/** Human-readable 1-based coordinate for a cell index, e.g. "Row 3 Column 5". */
export function describeMineCellName(
  index: number,
  cols: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const row = Math.floor(index / cols) + 1;
  const col = (index % cols) + 1;
  return translate.t("game.mineSweeper.board.cell.position", { row, col });
}

function describeRevealedCell(
  state: MineSweeperState,
  index: number,
  translate: Translate,
): string {
  if (state.mines[index] === 1) return translate.t("game.mineSweeper.board.cell.word.mine");
  const count = state.counts[index];
  if (count === 0) return translate.t("game.mineSweeper.board.cell.word.empty");
  return count === 1
    ? translate.t("game.mineSweeper.board.cell.word.adjacentOne")
    : translate.t("game.mineSweeper.board.cell.word.adjacentOther", { count });
}

/**
 * Neutral readback of the visible board state (no solver deductions): a header line followed by
 * one line per row, e.g. "Row 1: hidden, flagged, 2 adjacent mines, empty".
 */
export function summarizeMineBoard(
  state: MineSweeperState,
  translate: Translate = getEnglishTranslator(),
): string {
  const { rows, cols, revealed, flagged, counts, mines } = state;
  const minesLeft = state.minesCount - state.flaggedCount;
  const parts: string[] = [
    translate.t("game.mineSweeper.board.summary.head", {
      title: translate.t("game.mineSweeper.meta.title"),
      cols,
      rows,
      mines: state.minesCount,
      flags: minesLeft,
    }),
    translate.t("game.mineSweeper.board.summary.orientation"),
  ];
  for (let y = 0; y < rows; y++) {
    const cells: string[] = [];
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      if (revealed[idx] === 1) {
        if (mines[idx] === 1) {
          cells.push(translate.t("game.mineSweeper.board.cell.word.mine"));
        } else if (counts[idx] === 0) {
          cells.push(translate.t("game.mineSweeper.board.cell.word.empty"));
        } else {
          cells.push(
            translate.t("game.mineSweeper.board.summary.adjacent", { count: counts[idx] }),
          );
        }
      } else if (flagged[idx] === 1) {
        cells.push(translate.t("game.mineSweeper.board.cell.word.flagged"));
      } else {
        cells.push(translate.t("game.mineSweeper.board.cell.word.hidden"));
      }
    }
    parts.push(
      translate.t("game.mineSweeper.board.summary.row", { row: y + 1, cells: cells.join(", ") }),
    );
  }
  return parts.join(" ");
}

export function formatActionLabel(
  action: MineSweeperAction,
  cols: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const row = Math.floor(action.idx / cols) + 1;
  const col = (action.idx % cols) + 1;
  switch (action.kind) {
    case "flag":
      return translate.t("game.mineSweeper.action.label.flagged", { row, col });
    case "unflag":
      return translate.t("game.mineSweeper.action.label.unflagged", { row, col });
    case "chord":
      return action.revealedDelta > 0
        ? translate.t("game.mineSweeper.action.label.chordedDelta", {
            row,
            col,
            delta: action.revealedDelta,
          })
        : translate.t("game.mineSweeper.action.label.chorded", { row, col });
    case "reveal":
      return action.revealedDelta > 1
        ? translate.t("game.mineSweeper.action.label.revealedDelta", {
            row,
            col,
            delta: action.revealedDelta,
          })
        : translate.t("game.mineSweeper.action.label.revealed", { row, col });
  }
}

/**
 * Concise per-action consequence announcement: what changed, where, and the resulting counter.
 * Only reports observable board state (never solver deductions).
 */
export function buildMineActionAnnouncement(
  prev: MineSweeperState,
  next: MineSweeperState,
  idx: number,
  kind: MineSweeperActionKind,
  translate: Translate = getEnglishTranslator(),
): string {
  const cols = next.cols;
  const cellName = describeMineCellName(idx, cols, translate);

  if (kind === "flag" || kind === "unflag") {
    const minesLeft = next.minesCount - next.flaggedCount;
    return translate.t(
      kind === "flag" ? "game.mineSweeper.announce.flag" : "game.mineSweeper.announce.unflag",
      { cell: cellName, minesLeft },
    );
  }

  if (next.status === "lose") {
    const exploded = next.explodedIdx >= 0 ? next.explodedIdx : idx;
    const explodedName = describeMineCellName(exploded, cols, translate);
    const diagnosis = next.lossDiagnosis
      ? translate.formatMessage(next.lossDiagnosis.summary)
      : translate.t("game.mineSweeper.status.mineDetonated");
    return translate.t("game.mineSweeper.announce.loseCell", {
      cell: explodedName,
      diagnosis,
    });
  }

  const newlyRevealed: number[] = [];
  for (let i = 0; i < next.revealed.length; i++) {
    if (next.revealed[i] === 1 && prev.revealed[i] === 0) newlyRevealed.push(i);
  }
  if (newlyRevealed.length === 0) return "";
  if (newlyRevealed.length === 1 && kind === "reveal") {
    return translate.t("game.mineSweeper.announce.cellShows", {
      cell: cellName,
      desc: describeRevealedCell(next, newlyRevealed[0], translate),
    });
  }

  const prefix =
    kind === "chord"
      ? translate.t("game.mineSweeper.announce.chordPrefix", { cell: cellName })
      : "";
  if (newlyRevealed.length === 1) {
    const only = newlyRevealed[0];
    return (
      prefix +
      translate.t("game.mineSweeper.announce.revealedOne", {
        cell: describeMineCellName(only, cols, translate),
        desc: describeRevealedCell(next, only, translate),
      })
    );
  }

  const numbered = newlyRevealed.filter((i) => next.mines[i] === 0 && next.counts[i] > 0);
  const listed = numbered.slice(0, MAX_LISTED_REVEALS).map((i) =>
    translate.t("game.mineSweeper.announce.listedCell", {
      cell: describeMineCellName(i, cols, translate),
      count: next.counts[i],
    }),
  );
  const remaining = numbered.length - listed.length;
  let details = "";
  if (listed.length > 0) {
    let list = listed.join("; ");
    if (remaining > 0) {
      list += translate.t("game.mineSweeper.announce.moreNumbered", { count: remaining });
    }
    details = translate.t("game.mineSweeper.announce.revealedDetails", { list });
  }
  return (
    prefix +
    translate.t("game.mineSweeper.announce.revealedMany", { count: newlyRevealed.length }) +
    details
  );
}

/** Plain-text win sentence shared with the game-over banner live region. */
export function buildMineWinAnnouncement(
  state: MineSweeperState,
  translate: Translate = getEnglishTranslator(),
): string {
  const seconds = (state.elapsedMs / 1000).toFixed(2);
  return translate.t("game.mineSweeper.announce.win", { seconds });
}
