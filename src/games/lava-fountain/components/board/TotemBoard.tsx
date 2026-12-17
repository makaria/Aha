import {
  memo,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { getSoundEnabled } from "@/hooks/useSoundPreference";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { unlockAudioContext } from "@/lib/audio";
import { getGridNavTarget, GRID_NAV_KEYS } from "@/lib/rovingGrid";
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
  focusRequest?: { idx: number; nonce: number } | null;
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
  isFocusStop: boolean;
  footprintSummary?: string;
  onToggle: (idx: number) => void;
  onHover?: (idx: number) => void;
  onFocusCell?: (idx: number) => void;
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
  isFocusStop,
  footprintSummary,
  onToggle,
  onHover,
  onFocusCell,
  onKeyDown,
  registerRef,
}: TotemCellProps) {
  const t = useT();
  const overlayNotes: string[] = [];
  if (isHint) overlayNotes.push(t("game.lavaFountain.board.cellOverlayHint"));
  if (hasParityDot) overlayNotes.push(t("game.lavaFountain.board.cellOverlayParity"));
  if (isReplayStep) overlayNotes.push(t("game.lavaFountain.board.cellOverlayReplay"));
  if (inFootprint) overlayNotes.push(t("game.lavaFountain.board.cellOverlayFootprint"));
  if (footprintSummary) overlayNotes.push(footprintSummary);
  const extra = overlayNotes.length > 0 ? `, ${overlayNotes.join(", ")}` : "";
  return (
    <button
      ref={(el) => registerRef(idx, el)}
      type="button"
      role="gridcell"
      aria-colindex={col + 1}
      tabIndex={isFocusStop ? 0 : -1}
      disabled={!isInteractive}
      aria-label={t("game.lavaFountain.board.cellAria", {
        row: row + 1,
        col: col + 1,
        state: isFire
          ? t("game.lavaFountain.board.cellFire")
          : t("game.lavaFountain.board.cellWater"),
        hint: extra,
      })}
      data-testid={`totem-${row}-${col}`}
      data-state={isFire ? "fire" : "water"}
      data-replay-step={isReplayStep ? "true" : undefined}
      onClick={() => {
        if (isInteractive) onToggle(idx);
      }}
      onMouseEnter={onHover ? () => onHover(idx) : undefined}
      onFocus={onFocusCell ? () => onFocusCell(idx) : undefined}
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
  focusRequest,
}: TotemBoardProps) {
  const t = useT();
  const { rows, cols } = config;
  const isInteractive = isForge || status !== "won";
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const instructionsId = useId();
  const [focusIdx, setFocusIdx] = useState(0);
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

  const focusCell = useCallback(
    (target: number, scroll = false) => {
      const clamped = Math.max(0, Math.min(target, rows * cols - 1));
      setFocusIdx(clamped);
      const el = cellRefs.current[clamped];
      el?.focus();
      if (scroll) el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    [rows, cols],
  );

  useEffect(() => {
    if (!focusRequest) return;
    focusCell(focusRequest.idx, true);
    // Only re-run when a new focus request arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce]);

  const handleZoneFocus = useCallback((idx: number) => {
    setFocusIdx(idx);
    setHoveredIdx(idx);
  }, []);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
      if (e.metaKey || e.altKey) return;
      const isHomeEnd = e.key === "Home" || e.key === "End";
      if (e.ctrlKey && !isHomeEnd) return;
      if (!GRID_NAV_KEYS.includes(e.key)) return;
      const nextIndex = getGridNavTarget(e.key, index, rows, cols, {
        wrap: config.wrap,
        ctrlKey: e.ctrlKey,
      });
      if (nextIndex !== null) {
        e.preventDefault();
        focusCell(nextIndex);
      }
    },
    [cols, config.wrap, rows, focusCell],
  );

  const dense = Math.max(rows, cols) >= 10;

  return (
    <div className="lf-well flex w-full items-center justify-center rounded-xl p-1.5 sm:p-2.5">
      <p id={instructionsId} className="sr-only">
        {t("game.lavaFountain.board.srInstructions", { cols, rows })}
      </p>
      <div
        role="grid"
        aria-rowcount={rows}
        aria-colcount={cols}
        aria-describedby={instructionsId}
        aria-label={t("game.lavaFountain.board.ariaLabel", {
          title: t("game.lavaFountain.meta.title"),
          rows,
          cols,
        })}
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
            aria-rowindex={r + 1}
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
              const isFocusedCell = idx === hoveredIdx || idx === focusIdx;
              const footprintSummary =
                showHoverFootprint && isFocusedCell && footprintIndices && idx === hoveredIdx
                  ? t("game.lavaFountain.board.footprintPresses", {
                      cells: footprintIndices
                        .map((i) =>
                          t("game.lavaFountain.board.cellPosition", {
                            row: Math.floor(i / cols) + 1,
                            col: (i % cols) + 1,
                          }),
                        )
                        .join(", "),
                    })
                  : undefined;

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
                  isFocusStop={idx === focusIdx}
                  footprintSummary={footprintSummary}
                  onToggle={onToggleCell}
                  onHover={showHoverFootprint ? handleHover : undefined}
                  onFocusCell={handleZoneFocus}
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
