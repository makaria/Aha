import { useCallback, useDeferredValue, useMemo, useState, type ReactNode } from "react";
import {
  computeWhatIfPreview,
  type CatThoughtTrace,
  type ChatNoirConfig,
  type ChatNoirState,
  type EscapeField,
  type HexCoord,
  type WhatIfPreview,
} from "../../engine";
import { CatMindPanel, type MindPhase } from "../panels/CatMindPanel";
import { HexBoard } from "./HexBoard";

export interface ChatNoirPlayColumnProps {
  state: ChatNoirState;
  config: ChatNoirConfig;
  useCanvas: boolean;
  isDark: boolean;
  field: EscapeField;
  dagCells: Set<number>;
  thoughtTrace: CatThoughtTrace | null;
  hintCellIdx: number | null;
  onCellClick: (x: number, y: number) => void;
  replayBar: ReactNode;
  gameOverBanner: ReactNode;
}

function ChatNoirBoardStage({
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
  children,
}: Omit<ChatNoirPlayColumnProps, "replayBar" | "gameOverBanner"> & {
  mindPhase: MindPhase;
  children: ReactNode;
}) {
  const boardKey = `${state.seed}:${state.cursor}:${state.rows}:${state.cols}`;
  const [hover, setHover] = useState<{ key: string; cell: HexCoord } | null>(null);
  const activeHover = hover !== null && hover.key === boardKey ? hover.cell : null;
  const deferredHover = useDeferredValue(activeHover);

  const whatIfEnabled = config.showWhatIf && !useCanvas;
  const whatIfPreview = useMemo<WhatIfPreview | null>(() => {
    if (!whatIfEnabled) return null;
    return computeWhatIfPreview(state, deferredHover);
  }, [whatIfEnabled, state, deferredHover]);

  const handleCellHover = useMemo(
    () =>
      whatIfEnabled
        ? (x: number, y: number) => setHover({ key: boardKey, cell: { x, y } })
        : undefined,
    [whatIfEnabled, boardKey],
  );
  const handleCellLeave = useCallback(() => setHover(null), []);

  return (
    <div className="relative -mx-3 flex flex-1 items-center justify-center border-y border-line bg-surface p-1 sm:mx-0 sm:rounded-2xl sm:border sm:p-4 sm:shadow-xs">
      <HexBoard
        state={state}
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
      />

      {children}
    </div>
  );
}

/**
 * Isolates What-If hover state and Cat's Mind phase selection from `ChatNoirView`
 * and lifts `replayBar` / `gameOverBanner` above both state boundaries.
 */
export function ChatNoirPlayColumn({
  state,
  config,
  useCanvas,
  isDark,
  field,
  dagCells,
  thoughtTrace,
  hintCellIdx,
  onCellClick,
  replayBar,
  gameOverBanner,
}: ChatNoirPlayColumnProps) {
  const [mindPhase, setMindPhase] = useState<MindPhase>(1);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2">
      <ChatNoirBoardStage
        state={state}
        config={config}
        useCanvas={useCanvas}
        isDark={isDark}
        field={field}
        dagCells={dagCells}
        thoughtTrace={useCanvas ? null : thoughtTrace}
        mindPhase={mindPhase}
        hintCellIdx={hintCellIdx}
        onCellClick={onCellClick}
      >
        {gameOverBanner}
      </ChatNoirBoardStage>

      {replayBar}

      {!useCanvas && (
        <CatMindPanel trace={thoughtTrace} phase={mindPhase} onPhaseChange={setMindPhase} />
      )}
    </div>
  );
}
