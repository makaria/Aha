import { createGamePersistence, type PersistenceAdapter } from "@/lib/gamePersistence";
import { DEFAULT_GAME_UI_PREFS } from "@/lib/gameUiPrefs";
import { idbKeyValueStore, type KeyValueStore } from "@/lib/kvStore";
import { encodeBoardHex } from "./serialization";
import type {
  GameMode,
  GridPreset,
  LavaFountainPreferences,
  LavaFountainState,
  SavedForgedBoard,
  Topology,
} from "./types";

export const DEFAULT_LAVA_FOUNTAIN_PREFS: LavaFountainPreferences = {
  preset: "5x5",
  customRows: 5,
  customCols: 5,
  topology: "cross",
  wrap: false,
  showTotemMind: false,
  showHoverFootprint: false,
  showClickParity: false,
  ...DEFAULT_GAME_UI_PREFS,
};

export interface LavaFountainHistoryPayload {
  mode: GameMode;
  preset: GridPreset;
  rows: number;
  cols: number;
  topology: Topology;
  wrap: boolean;
  seed: number;
  dailyDate: string | null;
  campaignId: string | null;
  moves: number;
  moveIndices?: number[];
  boardHex?: string;
  parMoves: number | null;
  elapsedMs: number;
  won: boolean;
}

export type LavaFountainHistoryRecord = LavaFountainHistoryPayload & {
  id: number;
  playedAt: number;
};

export type LavaFountainPersistence = PersistenceAdapter<
  LavaFountainPreferences,
  LavaFountainHistoryRecord,
  LavaFountainState
>;

export const lavaFountainPersistence: LavaFountainPersistence = createGamePersistence<
  LavaFountainPreferences,
  LavaFountainHistoryPayload,
  LavaFountainState
>({
  gameId: "lava-fountain",
  configKey: "lava-fountain:config",
  defaultConfig: DEFAULT_LAVA_FOUNTAIN_PREFS,
  maxHistory: 100,
  toHistoryPayload: (state) => {
    if (state.status !== "won") return null;
    return {
      mode: state.mode,
      preset: state.preset,
      rows: state.config.rows,
      cols: state.config.cols,
      topology: state.config.topology,
      wrap: state.config.wrap,
      seed: state.seed,
      dailyDate: state.dailyDate,
      campaignId: state.campaignId,
      moves: state.cursor,
      moveIndices: state.moves.slice(0, state.cursor).map((m) => m.index),
      boardHex:
        state.mode === "random" && state.seed === 0
          ? encodeBoardHex(state.initialBoard)
          : undefined,
      parMoves: state.parMoves,
      elapsedMs: state.elapsedMs,
      won: true,
    };
  },
});

const FORGED_BOARDS_KEY = "lava-fountain:forged-boards";
const MAX_SAVED_FORGED_BOARDS = 50;

export async function loadSavedForgedBoards(
  store: KeyValueStore = idbKeyValueStore,
): Promise<SavedForgedBoard[]> {
  const loaded = await store.get<SavedForgedBoard[]>(FORGED_BOARDS_KEY);
  if (!Array.isArray(loaded)) return [];
  return loaded.filter(
    (item) =>
      item &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      item.config &&
      Array.isArray(item.board) &&
      item.board.length === item.config.rows * item.config.cols,
  );
}

export async function persistSavedForgedBoards(
  boards: SavedForgedBoard[],
  store: KeyValueStore = idbKeyValueStore,
): Promise<void> {
  await store.set(FORGED_BOARDS_KEY, boards.slice(0, MAX_SAVED_FORGED_BOARDS));
}
