import { useCallback, useDeferredValue, useMemo, useState } from "react";
import { cn } from "@/lib";
import {
  computeWhatIfPreview,
  type CatThoughtTrace,
  type ChatNoirConfig,
  type ChatNoirState,
  type EscapeField,
  type HexCoord,
  type WhatIfPreview,
} from "../../engine";
import type { MindPhase } from "../panels/CatMindPanel";
import { HexBoard, type ChatNoirFocusRequest } from "./HexBoard";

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
}: ChatNoirBoardStageProps) {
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
    <div
      className={cn(
        "mx-auto flex w-full items-center justify-center rounded-2xl border border-line bg-surface px-2 py-2 shadow-xs sm:p-4",
        !useCanvas &&
          "max-w-[min(100%,48rem,calc((100dvh-16rem)*1.12+1rem))] sm:max-w-[min(100%,48rem,calc((100dvh-14.5rem)*1.12+2rem))]",
      )}
    >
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
        focusRequest={focusRequest}
      />
    </div>
  );
}
