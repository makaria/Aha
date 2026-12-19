import type { Translate } from "@/i18n/catalog.types";
import { getEnglishTranslator } from "@/i18n/translate";
import { computeEscapeField } from "./cat";
import { toIndex } from "./hex";
import type { ChatNoirState } from "./types";

type DirectionKey =
  | "game.chatNoir.announce.dir.up"
  | "game.chatNoir.announce.dir.down"
  | "game.chatNoir.announce.dir.left"
  | "game.chatNoir.announce.dir.right"
  | "game.chatNoir.announce.dir.upLeft"
  | "game.chatNoir.announce.dir.upRight"
  | "game.chatNoir.announce.dir.downLeft"
  | "game.chatNoir.announce.dir.downRight";

function directionKey(dx: number, dy: number): DirectionKey | null {
  if (dx === 0 && dy === 0) return null;
  const vertical = dy < 0 ? "up" : dy > 0 ? "down" : "";
  const horizontal = dx < 0 ? "left" : dx > 0 ? "right" : "";
  if (vertical && horizontal) {
    const capital = `${horizontal[0].toUpperCase()}${horizontal.slice(1)}`;
    return `game.chatNoir.announce.dir.${vertical}${capital}` as DirectionKey;
  }
  return `game.chatNoir.announce.dir.${vertical || horizontal}` as DirectionKey;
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
  const dirKey = lastEntry
    ? directionKey(next.cat.x - lastEntry.catBefore.x, next.cat.y - lastEntry.catBefore.y)
    : null;
  const params = {
    row,
    col,
    catRow: next.cat.y + 1,
    catCol: next.cat.x + 1,
  };
  if (dirKey) {
    const dir = translate.t(dirKey);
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
