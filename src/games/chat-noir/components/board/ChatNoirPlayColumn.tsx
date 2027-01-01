import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { cn } from "@/lib";
import {
  computeWhatIfPreview,
  type CatThoughtTrace,
  type ChatNoirConfig,
  type ChatNoirState,
  type EscapeField,
  type ForgeTool,
  type GenerationProgress,
  type HexCoord,
  type WhatIfPreview,
} from "../../engine";
import type { MindPhase } from "../panels/CatMindPanel";
import { BoardGeometryContext, createBoardGeometry } from "./boardGeometry";
import { HexBoard, type ChatNoirFocusRequest } from "./HexBoard";
import { RainingWallsOverlay } from "./RainingWallsOverlay";

export interface ChatNoirBoardStageProps {
  state: ChatNoirState;
  config: ChatNoirConfig;
  useCanvas: boolean;
  isDark: boolean;
  field: EscapeField;
  dagCells: Set<number>;
  thoughtTrace: CatThoughtTrace | null;
  mindPhase: MindPhase;
  hintCellIdx: number | null;
  onCellClick: (x: number, y: number) => void;
  focusRequest?: ChatNoirFocusRequest | null;
  isGenerating?: boolean;
  generationProgress?: GenerationProgress | null;
  generationKey?: number;
  /** Increments when a newly generated board is revealed; drives the cat's fade-in. */
  catRevealKey?: number;
  /** Hide the cat while the generation animation is playing. */
  hideCat?: boolean;
  /** Active editing tool when in Forge mode. */
  forgeTool?: ForgeTool;
  /** Disable board interaction while Auto-Trap animates. */
  isAutoTrapping?: boolean;
}

/**
 * Isolates What-If hover state from `ChatNoirView` so hovering open hexes
 * does not re-render the surrounding frame or replay controls.
 */
export function ChatNoirBoardStage({
  state,
  config,
  useCanvas,
  isDark,
  field,
  dagCells,
  thoughtTrace,
  mindPhase,
  hintCellIdx,
  onCellClick,
  focusRequest,
  isGenerating = false,
  generationProgress = null,
  generationKey = 0,
  catRevealKey = 0,
  hideCat = false,
  forgeTool = "wall",
  isAutoTrapping = false,
}: ChatNoirBoardStageProps) {
  const boardKey = `${state.mode}:${state.seed}:${state.cursor}:${state.rows}:${state.cols}`;
  const [hover, setHover] = useState<{ key: string; cell: HexCoord } | null>(null);
  const activeHover = hover !== null && hover.key === boardKey ? hover.cell : null;
  const deferredHover = useDeferredValue(activeHover);

  const [settledKey, setSettledKey] = useState(0);
  const handleSettled = useCallback((key: number) => setSettledKey(key), []);
  const boardGeometry = useMemo(() => createBoardGeometry(), []);
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const generationAnimationEnabled = config.showGenerationAnimation;

  // While the wall animation is playing (or about to play), hide the board's own walls
  // so walls start from an empty board and only the animated walls are visible.
  const wallsHidden =
    generationAnimationEnabled &&
    !prefersReducedMotion &&
    !isGenerating &&
    generationKey > 0 &&
    settledKey !== generationKey;
  const boardState = useMemo<ChatNoirState>(() => {
    if (!wallsHidden) return state;
    const empty = new Uint8Array(state.rows * state.cols);
    return { ...state, initialBlocked: empty, blocked: empty };
  }, [wallsHidden, state]);

  const whatIfEnabled = config.showWhatIf && !useCanvas && state.mode === "play" && !isAutoTrapping;
  const whatIfPreview = useMemo<WhatIfPreview | null>(() => {
    if (!whatIfEnabled) return null;
    return computeWhatIfPreview(boardState, deferredHover);
  }, [whatIfEnabled, boardState, deferredHover]);

  const handleCellHover = useMemo(
    () =>
      whatIfEnabled
        ? (x: number, y: number) => setHover({ key: boardKey, cell: { x, y } })
        : undefined,
    [whatIfEnabled, boardKey],
  );
  const handleCellLeave = useCallback(() => setHover(null), []);

  return (
    <div
      className={cn(
        "relative mx-auto flex w-full items-center justify-center rounded-2xl border border-line bg-surface px-2 py-2 shadow-xs sm:p-4",
        !useCanvas &&
          "max-w-[min(100%,48rem,calc((100dvh-16rem)*1.12+1rem))] sm:max-w-[min(100%,48rem,calc((100dvh-14.5rem)*1.12+2rem))]",
      )}
    >
      <BoardGeometryContext.Provider value={boardGeometry}>
        <HexBoard
          state={boardState}
          config={config}
          useCanvas={useCanvas}
          isDark={isDark}
          field={field}
          dagCells={dagCells}
          whatIfPreview={whatIfPreview}
          thoughtTrace={thoughtTrace}
          mindPhase={mindPhase}
          hintCellIdx={hintCellIdx}
          onCellClick={onCellClick}
          onCellHover={handleCellHover}
          onCellLeave={whatIfEnabled ? handleCellLeave : undefined}
          focusRequest={focusRequest}
          catRevealKey={catRevealKey}
          hideCat={hideCat}
          wallsSnapKey={wallsHidden ? 0 : 1}
          forgeTool={forgeTool}
          isAutoTrapping={isAutoTrapping}
        />
        <RainingWallsOverlay
          isGenerating={isGenerating}
          progress={generationProgress}
          generationKey={generationKey}
          rows={state.rows}
          cols={state.cols}
          initialBlocked={state.initialBlocked}
          isDark={isDark}
          enabled={generationAnimationEnabled}
          settledKey={settledKey}
          onSettled={handleSettled}
        />
      </BoardGeometryContext.Provider>
    </div>
  );
}
