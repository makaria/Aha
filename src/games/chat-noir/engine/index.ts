export * from "./a11y";
export {
  AI_STRATEGIES,
  AI_STRATEGY_LIST,
  computeEscapeField,
  getShortestPathDagCells,
  traceCatThought,
  type CandidateEval,
  type CatStrategy,
  type CatThoughtTrace,
} from "./cat";
export type { GenerationProgress } from "./board";
export {
  computeBoardHint,
  computeWhatIfPreview,
  DESKTOP_CANVAS_CELL_THRESHOLD,
  type WhatIfPreview,
} from "./analysis";
export {
  clampGridSize,
  createChatNoirGame,
  createChatNoirGameFromBlocked,
  createChatNoirGameFromSnapshot,
  DEFAULT_GRID_SIZE,
  generateStartBlocked,
  getPrevCatIdx,
  getTargetWallCount,
  mayAddExtraWalls,
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  playTurn,
  seekStep,
  undoTurn,
  type CreateGameOptions,
  type SnapshotGameOptions,
} from "./game";
export {
  EVEN_ROW_DX,
  EVEN_ROW_DY,
  fromIndex,
  getNeighborIndices,
  hexBoardSize,
  hexDistance,
  hexPolygonPoints,
  hexToPixel,
  isBorder,
  isInBounds,
  ODD_ROW_DX,
  ODD_ROW_DY,
  pixelToHex,
  SQRT3,
  toIndex,
} from "./hex";
export {
  applyCatDir,
  bitsPerCell,
  decodeCatMoves,
  decodeUserMoves,
  decodeWalls,
  encodeCatMoves,
  encodeUserMoves,
  encodeWalls,
  stepToCatDir,
} from "./state";
export { createRng, getDailyDateString, randomSeed } from "@/lib/prng";
export { computeDailyStreak, getDailySeed, isDailyState } from "./daily";
export {
  buildChatNoirShareUrl,
  difficultyToShort,
  formatChatNoirShareMeta,
  formatShareSummary,
  gameFromSearch,
  hasReplayParams,
  hasSearchParams,
  searchEquals,
  stateToSearch,
  parseChatNoirSearch,
  parseChatNoirSearchParams,
  shortToDifficulty,
  type ChatNoirSearch,
  type ShortDifficulty,
} from "./serialization";
export { playBlockSound, playMeowSound, playWinSound, preloadChatNoirSounds } from "./sound";
export {
  chatNoirPersistence,
  computeBestMoves,
  DEFAULT_CHAT_NOIR_CONFIG,
  parseChatNoirConfig,
  parseChatNoirHistoryPayload,
  restoreChatNoirHistoryEntry,
  type ChatNoirConfig,
  type ChatNoirHistoryEntry,
  type ChatNoirHistoryPayload,
} from "./storage";
export type {
  ChatNoirState,
  Difficulty,
  EscapeField,
  GameStatus,
  HexCoord,
  HistoryEntry,
} from "./types";
