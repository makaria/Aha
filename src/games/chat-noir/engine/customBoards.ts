import type { Message, Translate } from "@/i18n/catalog.types";
import { msg } from "@/i18n/messages";
import { formatMessage, getEnglishTranslator } from "@/i18n/translate";
import {
  countWalls,
  createChatNoirGameFromSnapshot,
  createForgeGame,
  isPlayableCustomBoard,
} from "./game";
import { fromIndex, toIndex } from "./hex";
import { EMPTY_WALLS_TOKEN } from "./serialization";
import { decodeWalls, encodeWalls, getInitialCatIndex } from "./state";
import { MAX_SAVED_CUSTOM_BOARDS } from "./storage";
import type { ChatNoirMode, ChatNoirState, HexCoord, SavedCustomBoard } from "./types";

/**
 * Pure helpers for Chat Noir's Custom Board (Forge) mode and saved boards library.
 */
export function buildSavedCustomBoardList(
  state: ChatNoirState,
  rawName: string,
  existing: readonly SavedCustomBoard[],
  options?: {
    maxBoards?: number;
    now?: number;
    id?: string;
  },
): { nextBoards: SavedCustomBoard[]; forgeBaseName: string | null } | null {
  const targetBlocked = state.mode === "forge" ? state.blocked : state.initialBlocked;
  const targetCat =
    state.mode === "forge" ? state.cat : fromIndex(getInitialCatIndex(state), state.cols);
  const candidate: ChatNoirState = {
    ...state,
    cat: targetCat,
    blocked: targetBlocked,
    initialBlocked: targetBlocked,
  };
  if (!isPlayableCustomBoard(candidate).playable) return null;

  const encoded = encodeWalls(targetBlocked);
  const w = encoded || EMPTY_WALLS_TOKEN;
  const name = rawName.trim();
  const timestamp = options?.now ?? Date.now();
  const entry: SavedCustomBoard = {
    id: options?.id ?? `cn-custom-${timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    rows: state.rows,
    cols: state.cols,
    difficulty: state.difficulty,
    cat: toIndex(targetCat.x, targetCat.y, state.cols),
    w,
    wallCount: countWalls(targetBlocked),
    createdAt: timestamp,
  };
  const maxBoards = options?.maxBoards ?? MAX_SAVED_CUSTOM_BOARDS;
  return {
    nextBoards: [entry, ...existing].slice(0, maxBoards),
    forgeBaseName: name || null,
  };
}

/**
 * Derives the initial board and cat position when opening the current game in Edit (Forge) mode.
 */
export function prepareEditInForge(
  state: ChatNoirState,
  currentForgeBaseName: string | null,
  translate: Translate = getEnglishTranslator(),
): { blocked: Uint8Array; cat: HexCoord; forgeBaseName: string | undefined } {
  const editInitial = state.status !== "playing";
  const blocked = (editInitial ? state.initialBlocked : state.blocked).slice();
  const cat = editInitial
    ? fromIndex(getInitialCatIndex(state), state.cols)
    : { x: state.cat.x, y: state.cat.y };
  if (currentForgeBaseName) {
    return { blocked, cat, forgeBaseName: currentForgeBaseName };
  }
  const forgeBaseName =
    state.seed > 0
      ? translate.t("game.chatNoir.saveName.fromSeed", { seed: state.seed })
      : undefined;
  return { blocked, cat, forgeBaseName };
}

/** Descriptor for the default save name placeholder of the current board. */
export function suggestCustomBoardNameMessage(
  state: ChatNoirState,
  forgeBaseName: string | null,
  savedCount: number,
): Message {
  if (forgeBaseName) {
    return msg("game.chatNoir.saveName.custom", { name: forgeBaseName });
  }
  if (state.seed > 0) {
    return msg("game.chatNoir.saveName.seeded", {
      r: state.rows,
      c: state.cols,
      n: state.seed,
    });
  }
  return msg("game.chatNoir.saveName.default", {
    r: state.rows,
    c: state.cols,
    n: savedCount + 1,
  });
}

/** Suggests a default save name for the current board (English by default). */
export function suggestCustomBoardName(
  state: ChatNoirState,
  forgeBaseName: string | null,
  savedCount: number,
  translate: Translate = getEnglishTranslator(),
): string {
  return formatMessage(suggestCustomBoardNameMessage(state, forgeBaseName, savedCount), translate);
}

/**
 * Display name for a saved custom board: raw user name when present, otherwise a localized
 * fallback derived from dimensions and list index.
 */
export function savedCustomBoardDisplayName(
  saved: SavedCustomBoard,
  index: number,
  translate: Translate = getEnglishTranslator(),
): string {
  const userGiven = saved.name.trim();
  if (userGiven) return userGiven;
  return translate.t("game.chatNoir.saveName.default", {
    r: saved.rows,
    c: saved.cols,
    n: index + 1,
  });
}

/** Reconstructs either a Play or Forge `ChatNoirState` from a saved custom board record. */
export function stateFromSavedCustomBoard(
  saved: SavedCustomBoard,
  mode: ChatNoirMode,
): ChatNoirState {
  const total = saved.rows * saved.cols;
  const blocked = decodeWalls(saved.w, total);
  if (mode === "forge") {
    return createForgeGame({
      rows: saved.rows,
      cols: saved.cols,
      difficulty: saved.difficulty,
      blocked,
      cat: fromIndex(saved.cat, saved.cols),
    });
  }
  return createChatNoirGameFromSnapshot({
    rows: saved.rows,
    cols: saved.cols,
    difficulty: saved.difficulty,
    seed: 0,
    catStart: saved.cat,
    initialBlocked: blocked,
    moves: [],
    catPath: [],
    cursor: 0,
  });
}
