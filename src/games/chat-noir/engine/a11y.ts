import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { computeEscapeField } from "./cat";
import { toIndex } from "./hex";
import type { ChatNoirState, EscapeField, HexCoord } from "./types";

type DirectionKey =
  | "game.chatNoir.announce.dir.up"
  | "game.chatNoir.announce.dir.down"
  | "game.chatNoir.announce.dir.left"
  | "game.chatNoir.announce.dir.right"
  | "game.chatNoir.announce.dir.upLeft"
  | "game.chatNoir.announce.dir.upRight"
  | "game.chatNoir.announce.dir.downLeft"
  | "game.chatNoir.announce.dir.downRight"
  | "game.chatNoir.announce.dir.inPlace";

type DifficultyKey =
  | "game.chatNoir.difficulty.easy"
  | "game.chatNoir.difficulty.normal"
  | "game.chatNoir.difficulty.hard";

const DIFFICULTY_KEY: Record<ChatNoirState["difficulty"], DifficultyKey> = {
  easy: "game.chatNoir.difficulty.easy",
  normal: "game.chatNoir.difficulty.normal",
  hard: "game.chatNoir.difficulty.hard",
};

function directionKey(dx: number, dy: number): DirectionKey {
  if (dx === 0 && dy === 0) return "game.chatNoir.announce.dir.inPlace";
  const vertical = dy < 0 ? "up" : dy > 0 ? "down" : "";
  const horizontal = dx < 0 ? "left" : dx > 0 ? "right" : "";
  if (vertical && horizontal) {
    const capital = `${horizontal[0].toUpperCase()}${horizontal.slice(1)}`;
    return `game.chatNoir.announce.dir.${vertical}${capital}` as DirectionKey;
  }
  return `game.chatNoir.announce.dir.${vertical || horizontal}` as DirectionKey;
}

export function describeHexCellName(
  index: number,
  cols: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const row = Math.floor(index / cols) + 1;
  const col = (index % cols) + 1;
  return translate.t("game.chatNoir.board.summary.cellPosition", { row, col });
}

/** Spoken direction word for a hex hop delta (screen rows increase downward). */
export function describeHexDirection(
  before: HexCoord,
  after: HexCoord,
  translate: Translate = getEnglishTranslator(),
): string {
  return translate.t(directionKey(after.x - before.x, after.y - before.y));
}

function describeEdgeDistance(dist: number, translate: Translate): string {
  return Number.isFinite(dist)
    ? translate.t("game.chatNoir.board.cell.distSteps", { dist })
    : translate.t("game.chatNoir.board.cell.enclosed");
}

/**
 * Neutral readback of the visible board: dimensions, cat location and edge distance, wall list,
 * and a row-by-row map of each hex's steps to the nearest edge. No solver/hint information.
 */
export function summarizeHexBoard(
  state: ChatNoirState,
  field?: EscapeField,
  translate: Translate = getEnglishTranslator(),
): string {
  const { rows, cols, cat, blocked, difficulty } = state;
  const escapeField = field ?? computeEscapeField(rows, cols, blocked);
  const catIdx = toIndex(cat.x, cat.y, cols);
  const catDist = escapeField.dist[catIdx];
  const walls: string[] = [];
  for (let i = 0; i < blocked.length; i++) {
    if (blocked[i] === 1) walls.push(describeHexCellName(i, cols, translate));
  }
  const parts: string[] = [
    translate.t("game.chatNoir.board.summary.head", {
      title: translate.t("game.chatNoir.meta.title"),
      rows,
      cols,
      difficulty: translate.t(DIFFICULTY_KEY[difficulty]),
    }),
    translate.t("game.chatNoir.board.summary.orientation"),
    translate.t("game.chatNoir.board.summary.cat", {
      cell: describeHexCellName(catIdx, cols, translate),
      distance: describeEdgeDistance(catDist, translate),
    }),
    walls.length > 0
      ? translate.t("game.chatNoir.board.summary.walls", {
          count: walls.length,
          list: walls.join(", "),
        })
      : translate.t("game.chatNoir.board.summary.noWalls"),
    translate.t("game.chatNoir.board.summary.legend"),
  ];
  for (let y = 0; y < rows; y++) {
    const cells: string[] = [];
    for (let x = 0; x < cols; x++) {
      const idx = y * cols + x;
      if (idx === catIdx) cells.push(translate.t("game.chatNoir.board.word.cat"));
      else if (blocked[idx] === 1) cells.push(translate.t("game.chatNoir.board.word.wall"));
      else {
        const d = escapeField.dist[idx];
        cells.push(
          Number.isFinite(d) ? String(d) : translate.t("game.chatNoir.board.cell.enclosed"),
        );
      }
    }
    parts.push(
      translate.t("game.chatNoir.board.summary.row", { row: y + 1, cells: cells.join(", ") }),
    );
  }
  return parts.join(" ");
}

/** Builds the aria-live announcement for a wall placement, so phrasing lives in pure code. */
export function buildMoveAnnouncement(
  next: ChatNoirState,
  x: number,
  y: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const row = y + 1;
  const col = x + 1;
  if (next.status === "win") {
    return translate.t("game.chatNoir.announce.placedTrapped", { row, col, moves: next.cursor });
  }
  const lastEntry = next.cursor > 0 ? next.history[next.cursor - 1] : undefined;
  if (next.status === "lose") {
    return translate.t("game.chatNoir.announce.placedEscaped", {
      row,
      col,
      catRow: next.cat.y + 1,
      catCol: next.cat.x + 1,
    });
  }
  const dist = computeEscapeField(next.rows, next.cols, next.blocked).dist[
    toIndex(next.cat.x, next.cat.y, next.cols)
  ];
  const moved =
    lastEntry !== undefined &&
    (next.cat.x !== lastEntry.catBefore.x || next.cat.y !== lastEntry.catBefore.y);
  const params = {
    row,
    col,
    catRow: next.cat.y + 1,
    catCol: next.cat.x + 1,
  };
  if (moved) {
    const dir = translate.t(
      directionKey(next.cat.x - lastEntry.catBefore.x, next.cat.y - lastEntry.catBefore.y),
    );
    if (Number.isFinite(dist)) {
      return translate.t("game.chatNoir.announce.placedHoppedDir", { ...params, dir, dist });
    }
    return translate.t("game.chatNoir.announce.placedHoppedDirEnclosed", { ...params, dir });
  }
  if (Number.isFinite(dist)) {
    return translate.t("game.chatNoir.announce.placedHopped", { ...params, dist });
  }
  return translate.t("game.chatNoir.announce.placedHoppedEnclosed", params);
}
