export * from "./a11y";
export {
  AI_STRATEGIES,
  AI_STRATEGY_LIST,
  canOptimalPlayerCatchCat,
  chooseCatMove,
  computeBestHintCell,
  computeEscapeField,
  computeHintCell,
  computeMinVertexCut,
  countOpenNeighbors,
  evaluateCatMove,
  getShortestPathDagCells,
  traceCatThought,
  tracePrimaryEscapePath,
  type CandidateEval,
  type CatMoveEvaluation,
  type CatStrategy,
  type CatThoughtTrace,
  type ComputeBestHintParams,
  type MinimaxMoveReport,
  type MinVertexCut,
  type StrategyContext,
} from "./ai";
export {
  computeBoardHint,
  computeWhatIfPreview,
  DESKTOP_CANVAS_CELL_THRESHOLD,
  type WhatIfPreview,
} from "./analysis";
export { buildMoveAnnouncement } from "./controller";
export {
  clampGridSize,
  createChatNoirGame,
  DEFAULT_GRID_SIZE,
  generateStartBlocked,
  getTargetWallCount,
  mayAddExtraWalls,
  MAX_GRID_SIZE,
  MIN_GRID_SIZE,
  playTurn,
  seekStep,
  undoTurn,
  type CreateGameOptions,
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
export { createRng, getDailyDateString, randomSeed } from "@/lib/prng";
export { computeDailyStreak, getDailySeed, isDailyState } from "./daily";
export {
  buildChatNoirShareUrl,
  decodeMoves,
  encodeMoves,
  formatChatNoirShareMeta,
  formatShareSummary,
  gameFromSearch,
  hasReplayParams,
  hasSearchParams,
  searchEquals,
  stateToSearch,
  parseChatNoirSearch,
  parseChatNoirSearchParams,
  type ChatNoirSearch,
} from "./serialization";
export { playBlockSound, playMeowSound, playWinSound, preloadChatNoirSounds } from "./sound";
export {
  chatNoirPersistence,
  computeBestMoves,
  DEFAULT_CHAT_NOIR_CONFIG,
  parseChatNoirConfig,
  parseChatNoirHistoryPayload,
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
