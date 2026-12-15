import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import { cn } from "@/lib";
import { unlockAudioContext } from "@/lib/audio";
import totemFireSvg from "../../assets/totem-fire.svg";
import totemWaterSvg from "../../assets/totem-water.svg";
import { getCachedNeighborTable, type GameStatus, type TotemBoardConfig } from "../../engine";
import type { HintOverlayMode } from "../../hooks/useLavaFountainSession";

export interface TotemBoardProps {
  board: readonly number[];
  clickedParity: readonly number[];
  config: TotemBoardConfig;
  status: GameStatus;
  isForge: boolean;
  hintMode: HintOverlayMode;
  activeOptimalSolution: readonly number[] | null;
  showHoverFootprint: boolean;
  showClickParity: boolean;
  replayHighlightIdx?: number | null;
  onToggleCell: (index: number) => void;
}

interface TotemCellProps {
  idx: number;
  row: number;
  col: number;
  isFire: boolean;
  isHint: boolean;
  isReplayStep: boolean;
  inFootprint: boolean;
  hasParityDot: boolean;
  isInteractive: boolean;
  dense: boolean;
  onToggle: (idx: number) => void;
  onHover?: (idx: number) => void;
  onKeyDown: (e: KeyboardEvent<HTMLButtonElement>, idx: number) => void;
  registerRef: (idx: number, el: HTMLButtonElement | null) => void;
}

const TotemCell = memo(function TotemCell({
  idx,
  row,
  col,
  isFire,
  isHint,
  isReplayStep,
  inFootprint,
  hasParityDot,
  isInteractive,
  dense,
  onToggle,
  onHover,
  onKeyDown,
  registerRef,
}: TotemCellProps) {
  return (
    <button
      ref={(el) => registerRef(idx, el)}
      type="button"
      role="gridcell"
      tabIndex={idx === 0 ? 0 : -1}
      disabled={!isInteractive}
      aria-label={`Row ${row + 1} Column ${col + 1}: ${isFire ? "Fire Totem (lit)" : "Water Totem (extinguished)"}${isHint ? ", recommended move" : ""}`}
      data-testid={`totem-${row}-${col}`}
      data-state={isFire ? "fire" : "water"}
      data-replay-step={isReplayStep ? "true" : undefined}
      onClick={() => {
        if (isInteractive) onToggle(idx);
      }}
      onMouseEnter={onHover ? () => onHover(idx) : undefined}
      onKeyDown={(e) => onKeyDown(e, idx)}
      className={cn(
        "lf-totem-cell relative flex items-center justify-center overflow-hidden border",
        dense ? "rounded-md p-0.5" : "rounded-xl p-1",
        isFire ? "lf-tile-fire" : "lf-tile-water",
        inFootprint && "lf-tile-footprint",
        isHint && "lf-tile-hint",
        isReplayStep && "lf-tile-replay",
      )}
    >
      <img
        src={totemFireSvg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="lf-layer-fire pointer-events-none absolute inset-[8%] h-[84%] w-[84%] object-contain"
      />
      <img
        src={totemWaterSvg}
        alt=""
        aria-hidden="true"
        draggable={false}
        className="lf-layer-water pointer-events-none absolute inset-[8%] h-[84%] w-[84%] object-contain"
      />
      {hasParityDot && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1 right-1 h-2 w-2 rounded-full bg-amber-400 ring-1 ring-black/40"
        />
      )}
    </button>
  );
});

export function TotemBoard({
  board,
  clickedParity,
  config,
  status,
  isForge,
  hintMode,
  activeOptimalSolution,
  showHoverFootprint,
  showClickParity,
  replayHighlightIdx = null,
  onToggleCell,
}: TotemBoardProps) {
  const { rows, cols } = config;
  const isInteractive = isForge || status !== "won";
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hoverResetKey = `${rows}x${cols}:${config.topology}:${config.wrap}:${showHoverFootprint}`;
  const [prevHoverResetKey, setPrevHoverResetKey] = useState(hoverResetKey);
  if (hoverResetKey !== prevHoverResetKey) {
    setPrevHoverResetKey(hoverResetKey);
    if (hoveredIdx !== null) setHoveredIdx(null);
  }

  useEffect(() => {
    const total = rows * cols;
    if (cellRefs.current.length > total) {
      cellRefs.current.length = total;
    }
  }, [cols, rows]);

  const neighborTable = useMemo(
    () => (showHoverFootprint && !isForge ? getCachedNeighborTable(config) : null),
    [config, isForge, showHoverFootprint],
  );

  const footprintIndices: readonly number[] | null = useMemo(() => {
    if (!showHoverFootprint || hoveredIdx === null || !isInteractive) return null;
    if (isForge) return [hoveredIdx];
    return neighborTable?.[hoveredIdx] ?? null;
  }, [hoveredIdx, isForge, isInteractive, neighborTable, showHoverFootprint]);

  const registerRef = useCallback((idx: number, el: HTMLButtonElement | null) => {
    cellRefs.current[idx] = el;
  }, []);

  const handleHover = useCallback((idx: number) => {
    setHoveredIdx(idx);
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
      const r = Math.floor(index / cols);
      const c = index % cols;
      let nextIndex: number | null = null;

      if (e.key === "ArrowUp") nextIndex = ((r - 1 + rows) % rows) * cols + c;
      else if (e.key === "ArrowDown") nextIndex = ((r + 1) % rows) * cols + c;
      else if (e.key === "ArrowLeft") nextIndex = r * cols + ((c - 1 + cols) % cols);
      else if (e.key === "ArrowRight") nextIndex = r * cols + ((c + 1) % cols);

      if (nextIndex !== null) {
        e.preventDefault();
        cellRefs.current[nextIndex]?.focus();
      }
    },
    [cols, rows],
  );

  const dense = Math.max(rows, cols) >= 10;

  return (
    <div className="lf-well flex w-full items-center justify-center rounded-xl p-1.5 sm:p-2.5">
      <div
        role="grid"
        aria-label={`Lava Fountain ${rows} by ${cols} totem board`}
        className="grid max-w-[min(92vw,500px)] select-none"
        style={{
          width: `min(100%, calc(min(60dvh, 500px) * ${cols} / ${rows}))`,
          aspectRatio: `${cols} / ${rows}`,
          maxHeight: "min(60dvh, 500px)",
          gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          gap: dense ? "3px" : "6px",
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          if (e.pointerType === "touch") setHoveredIdx(null);
          if (getSoundEnabled()) unlockAudioContext();
        }}
        onMouseLeave={showHoverFootprint ? () => setHoveredIdx(null) : undefined}
      >
        {Array.from({ length: rows }, (_, r) => (
          <div
            key={r}
            role="row"
            className="grid"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gap: dense ? "3px" : "6px",
            }}
          >
            {Array.from({ length: cols }, (_, c) => {
              const idx = r * cols + c;
              const isFire = board[idx] === 1;
              const isOptimalHint = hintMode === "optimal" && activeOptimalSolution?.[idx] === 1;
              const inFootprint = footprintIndices?.includes(idx) ?? false;
              const hasParityDot = showClickParity && clickedParity[idx] === 1;

              return (
                <TotemCell
                  key={idx}
                  idx={idx}
                  row={r}
                  col={c}
                  isFire={isFire}
                  isHint={isOptimalHint}
                  isReplayStep={idx === replayHighlightIdx}
                  inFootprint={inFootprint}
                  hasParityDot={hasParityDot}
                  isInteractive={isInteractive}
                  dense={dense}
                  onToggle={onToggleCell}
                  onHover={showHoverFootprint ? handleHover : undefined}
                  onKeyDown={handleKeyDown}
                  registerRef={registerRef}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
