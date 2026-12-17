import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import { getGridNavTarget, GRID_NAV_KEYS } from "@/lib/rovingGrid";
import { vibrate } from "@/lib/haptics";
import {
  forEachNeighbor,
  resolveTapIntent,
  type InteractionMode,
  type MineSweeperState,
  type SolverAnalysis,
  type SolverHint,
} from "../../engine";
import {
  computeBoardStepTransition,
  createBoardStepSnapshot,
  createInitialBoardStepTransition,
  getAnimationBoardKey,
} from "./boardAnimation";
import type { BoardFocusRequest } from "./MineBoard";

export interface MineBoardGridProps {
  state: MineSweeperState;
  mode: InteractionMode;
  analysis: SolverAnalysis | null;
  activeHint: SolverHint | null;
  showProbabilities: boolean;
  showDeduced: boolean;
  showReplayAction?: boolean;
  onReveal: (idx: number) => void;
  onFlag: (idx: number) => void;
  onChord: (idx: number) => void;
  onPressingChange?: (pressing: boolean) => void;
  focusRequest?: BoardFocusRequest | null;
}

const NUMBER_COLORS: Record<number, string> = {
  1: "text-[var(--ms-num-1)]",
  2: "text-[var(--ms-num-2)]",
  3: "text-[var(--ms-num-3)]",
  4: "text-[var(--ms-num-4)]",
  5: "text-[var(--ms-num-5)]",
  6: "text-[var(--ms-num-6)]",
  7: "text-[var(--ms-num-7)]",
  8: "text-[var(--ms-num-8)]",
};

function getGridSizeTier(cols: number): "sm" | "md" | "lg" {
  if (cols <= 10) return "sm";
  if (cols <= 18) return "md";
  return "lg";
}

function FlagIcon({ crossed = false, className }: { crossed?: boolean; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className={cn("h-[62%] w-[62%]", className)}>
      <path d="M5 3v14h1.6V3H5z" className="fill-ink-secondary" />
      <path d="M6.6 3.5L15.5 7l-8.9 3.8V3.5z" className="fill-red-500 dark:fill-red-400" />
      <path d="M3.5 16.2h7.5v1.5H3.5v-1.5z" className="fill-ink-secondary" />
      {crossed && (
        <path
          d="M3 3l14 14M17 3L3 17"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          className="text-red-600 dark:text-red-400"
        />
      )}
    </svg>
  );
}

function MineIcon({ detonated = false }: { detonated?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" className="h-[64%] w-[64%]">
      <g className={detonated ? "fill-white stroke-white" : "fill-ink stroke-ink"}>
        <circle cx="10" cy="10" r="4.6" />
        <path
          d="M10 2.5v2.2M10 15.3v2.2M2.5 10h2.2M15.3 10h2.2M4.7 4.7l1.6 1.6M13.7 13.7l1.6 1.6M15.3 4.7l-1.6 1.6M6.3 13.7l-1.6 1.6"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </g>
      <circle cx="8.4" cy="8.4" r="1.2" className={detonated ? "fill-red-200" : "fill-surface"} />
    </svg>
  );
}

export function MineBoardGrid({
  state,
  mode,
  analysis,
  activeHint,
  showProbabilities,
  showDeduced,
  showReplayAction = false,
  onReveal,
  onFlag,
  onChord,
  onPressingChange,
  focusRequest,
}: MineBoardGridProps) {
  const t = useT();
  const { rows, cols, mines, counts, revealed, flagged, status, explodedIdx } = state;
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const instructionsId = useId();
  const [focusIdx, setFocusIdx] = useState(
    () => Math.floor(rows / 2) * cols + Math.floor(cols / 2),
  );
  const [pressedCells, setPressedCells] = useState<Set<number>>(() => new Set());
  const [prevSeed, setPrevSeed] = useState(state.seed);
  if (state.seed !== prevSeed) {
    setPrevSeed(state.seed);
    if (pressedCells.size > 0) setPressedCells(new Set());
  }

  const animBoardKey = getAnimationBoardKey(state);
  const [stepTrack, setStepTrack] = useState(() => ({
    snapshot: createBoardStepSnapshot(state),
    transition: createInitialBoardStepTransition(state),
  }));

  let transition = stepTrack.transition;
  if (
    animBoardKey !== stepTrack.snapshot.boardKey ||
    state.cursor !== stepTrack.snapshot.cursor ||
    state.moves !== stepTrack.snapshot.movesRef
  ) {
    transition = computeBoardStepTransition(
      stepTrack.snapshot,
      state,
      stepTrack.transition.seq + 1,
    );
    setStepTrack({
      snapshot: createBoardStepSnapshot(state),
      transition,
    });
  }

  // Gently keep the replayed action cell visible inside horizontally scrollable wells (e.g. Expert on mobile).
  useEffect(() => {
    if (!showReplayAction || transition.actionIdx < 0) return;
    const container = scrollContainerRef.current;
    const grid = gridRef.current;
    if (!container || !grid || container.scrollWidth <= container.clientWidth) return;
    const cellEl = grid.querySelector<HTMLElement>(`[data-cell-idx="${transition.actionIdx}"]`);
    if (!cellEl) return;
    const cellLeft = cellEl.offsetLeft;
    const cellRight = cellLeft + cellEl.offsetWidth;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;
    if (cellLeft < viewLeft) {
      container.scrollLeft = Math.max(0, cellLeft - 12);
    } else if (cellRight > viewRight) {
      container.scrollLeft = cellRight - container.clientWidth + 12;
    }
  }, [showReplayAction, transition.actionIdx, transition.seq]);

  // Reset horizontal/vertical board scroll whenever dimensions or seed change (e.g. New Game or preset switch).
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    el.scrollTop = 0;
  }, [rows, cols, state.seed]);

  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);
  const chordPendingRef = useRef<number | null>(null);
  const pressOriginIdxRef = useRef<number | null>(null);
  const suppressNextLeftUpRef = useRef(false);
  const touchStartPosRef = useRef<{ x: number; y: number } | null>(null);

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    touchStartPosRef.current = null;
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  useEffect(() => {
    onPressingChange?.(pressedCells.size > 0);
  }, [pressedCells.size, onPressingChange]);

  useEffect(() => {
    return () => {
      onPressingChange?.(false);
    };
  }, [onPressingChange]);

  // Reset pressed state if pointer is released anywhere outside the board.
  useEffect(() => {
    const clear = () => {
      setPressedCells((prev) => (prev.size > 0 ? new Set() : prev));
      chordPendingRef.current = null;
      pressOriginIdxRef.current = null;
      suppressNextLeftUpRef.current = false;
      clearLongPress();
    };
    window.addEventListener("pointerup", clear);
    window.addEventListener("pointercancel", clear);
    return () => {
      window.removeEventListener("pointerup", clear);
      window.removeEventListener("pointercancel", clear);
    };
  }, [clearLongPress]);

  const computeChordPreview = useCallback(
    (idx: number): Set<number> => {
      const next = new Set<number>();
      forEachNeighbor(idx, rows, cols, (nIdx) => {
        if (revealed[nIdx] === 0 && flagged[nIdx] === 0) {
          next.add(nIdx);
        }
      });
      return next;
    },
    [rows, cols, revealed, flagged],
  );

  const handlePointerDown = (e: PointerEvent<HTMLButtonElement>, idx: number) => {
    if (status === "win" || status === "lose") return;
    longPressFiredRef.current = false;
    suppressNextLeftUpRef.current = false;
    clearLongPress();

    // Pro-grade instant right-click flagging on pointerdown (desktop mouse)
    if (e.button === 2 && e.pointerType === "mouse") {
      e.preventDefault();
      if (revealed[idx] === 0) {
        onFlag(idx);
      } else if (e.buttons === 3) {
        // Left+Right simultaneous chord preview
        chordPendingRef.current = idx;
        pressOriginIdxRef.current = idx;
        setPressedCells(computeChordPreview(idx));
      }
      return;
    }

    // Middle-click or Left+Right simultaneous chord preview
    if (e.button === 1 || e.buttons === 3) {
      e.preventDefault();
      if (revealed[idx] === 1 && counts[idx] > 0) {
        chordPendingRef.current = idx;
        pressOriginIdxRef.current = idx;
        setPressedCells(computeChordPreview(idx));
      }
      return;
    }

    if (e.button !== 0) return;
    pressOriginIdxRef.current = idx;

    // Revealed numbered tile: chord preview
    if (revealed[idx] === 1 && counts[idx] > 0) {
      chordPendingRef.current = idx;
      setPressedCells(computeChordPreview(idx));
      return;
    }

    // Covered tile press feedback + touch long-press to flag
    if (revealed[idx] === 0 && flagged[idx] === 0) {
      setPressedCells(new Set([idx]));
    }

    if (e.pointerType === "touch" && revealed[idx] === 0) {
      touchStartPosRef.current = { x: e.clientX, y: e.clientY };
      longPressTimerRef.current = window.setTimeout(() => {
        longPressFiredRef.current = true;
        pressOriginIdxRef.current = null;
        touchStartPosRef.current = null;
        setPressedCells(new Set());
        vibrate(12);
        onFlag(idx);
      }, 280);
    }
  };

  const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== "touch" || !touchStartPosRef.current) return;
    if (
      Math.hypot(e.clientX - touchStartPosRef.current.x, e.clientY - touchStartPosRef.current.y) > 8
    ) {
      clearLongPress();
      pressOriginIdxRef.current = null;
      setPressedCells(new Set());
    }
  };

  const handlePointerUp = (e: PointerEvent<HTMLButtonElement>, idx: number) => {
    clearLongPress();
    if (status === "win" || status === "lose") return;

    const wasChord = chordPendingRef.current === idx;
    const originIdx = pressOriginIdxRef.current;
    chordPendingRef.current = null;
    pressOriginIdxRef.current = null;
    setPressedCells(new Set());

    if (longPressFiredRef.current) {
      longPressFiredRef.current = false;
      return;
    }

    if (e.button === 2 && e.pointerType === "mouse") {
      if (wasChord) {
        onChord(idx);
        if ((e.buttons & 1) !== 0) {
          suppressNextLeftUpRef.current = true;
        }
      }
      return;
    }

    if (e.button === 0 && suppressNextLeftUpRef.current) {
      suppressNextLeftUpRef.current = false;
      return;
    }

    if (wasChord && revealed[idx] === 1 && counts[idx] > 0) {
      onChord(idx);
      return;
    }

    if (e.button !== 0 || originIdx !== idx) return;

    const action = resolveTapIntent(state, mode, idx);
    if (action === "reveal") onReveal(idx);
    else if (action === "flag") onFlag(idx);
    else if (action === "chord") onChord(idx);
  };

  const focusCellByIndex = useCallback(
    (targetIdx: number, scroll = false) => {
      const clamped = Math.max(0, Math.min(targetIdx, rows * cols - 1));
      setFocusIdx(clamped);
      const el = gridRef.current?.querySelector<HTMLButtonElement>(`[data-cell-idx="${clamped}"]`);
      el?.focus();
      if (scroll) el?.scrollIntoView({ block: "nearest", inline: "nearest" });
    },
    [rows, cols],
  );

  useEffect(() => {
    if (!focusRequest) return;
    focusCellByIndex(focusRequest.idx, true);
    // Only re-run when a new focus request (nonce) arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    if (e.metaKey || e.altKey) return;
    const isHomeEnd = e.key === "Home" || e.key === "End";
    if (e.ctrlKey && !isHomeEnd) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const action = resolveTapIntent(state, mode, idx);
      if (action === "reveal") onReveal(idx);
      else if (action === "flag") onFlag(idx);
      else if (action === "chord") onChord(idx);
      return;
    }
    if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      e.stopPropagation();
      if (status !== "win" && status !== "lose" && revealed[idx] === 0) onFlag(idx);
      return;
    }
    if (GRID_NAV_KEYS.includes(e.key)) {
      const target = getGridNavTarget(e.key, idx, rows, cols, { ctrlKey: e.ctrlKey });
      if (target !== null) {
        e.preventDefault();
        focusCellByIndex(target);
      }
      return;
    }
  };

  const gridSizeTier = getGridSizeTier(cols);
  const rowIndices = useMemo(() => Array.from({ length: rows }, (_, y) => y), [rows]);
  const colIndices = useMemo(() => Array.from({ length: cols }, (_, x) => x), [cols]);
  const isGameOver = status === "win" || status === "lose";
  const isLost = status === "lose";

  return (
    <>
      <p id={instructionsId} className="sr-only">
        {t("game.mineSweeper.board.srInstructions", { cols, rows })}
      </p>
      <div ref={scrollContainerRef} className="ms-well w-full overflow-x-auto">
        <div
          ref={gridRef}
          role="grid"
          aria-rowcount={rows}
          aria-colcount={cols}
          aria-describedby={instructionsId}
          data-size={gridSizeTier}
          aria-label={t("game.mineSweeper.board.ariaLabel", {
            title: t("game.mineSweeper.meta.title"),
            cols,
            rows,
          })}
          onContextMenu={(e) => e.preventDefault()}
          className="ms-grid mx-auto flex w-fit flex-col select-none"
        >
          {rowIndices.map((y) => (
            <div key={y} role="row" aria-rowindex={y + 1} className="flex">
              {colIndices.map((x) => {
                const idx = y * cols + x;
                const isRevealed = revealed[idx] === 1;
                const isFlagged = flagged[idx] === 1;
                const isMine = mines[idx] === 1;
                const count = counts[idx];
                const isDetonated = idx === explodedIdx;
                const isWrongFlag = isLost && isFlagged && !isMine;
                const isRevealedMine = isLost && isMine && !isFlagged && !isDetonated;
                const isPressed = pressedCells.has(idx);
                const isHint = activeHint?.cellIdx === idx;
                const revealDelay =
                  isRevealed && !isDetonated ? transition.revealedDelays.get(idx) : undefined;
                const isNewlyFlagged = isFlagged && transition.newlyFlagged.has(idx);
                const isNewlyUnflagged =
                  !isFlagged && !isRevealed && transition.newlyUnflagged.has(idx);
                const isBoomPop = isDetonated && transition.justExplodedIdx === idx;
                const isChordOrigin = isRevealed && transition.chordOriginIdx === idx;
                const isReplayAction =
                  showReplayAction &&
                  transition.actionIdx === idx &&
                  transition.actionKind !== null;

                const isDeducedSafe =
                  showDeduced && !isRevealed && !isFlagged && analysis?.safeCells.has(idx);
                const isDeducedMine =
                  showDeduced && !isRevealed && !isFlagged && analysis?.mineCells.has(idx);
                const prob =
                  showProbabilities && !isRevealed && !isFlagged
                    ? analysis?.probabilities.get(idx)
                    : undefined;

                const row = y + 1;
                const col = x + 1;
                let ariaLabel = t("game.mineSweeper.board.cell.hidden", { row, col });
                if (isDetonated) {
                  ariaLabel = t("game.mineSweeper.board.cell.detonated", { row, col });
                } else if (isWrongFlag) {
                  ariaLabel = t("game.mineSweeper.board.cell.wrongFlag", { row, col });
                } else if (isRevealedMine) {
                  ariaLabel = t("game.mineSweeper.board.cell.mine", { row, col });
                } else if (isFlagged) {
                  ariaLabel = t("game.mineSweeper.board.cell.flagged", { row, col });
                } else if (isRevealed) {
                  ariaLabel =
                    count === 0
                      ? t("game.mineSweeper.board.cell.empty", { row, col })
                      : t("game.mineSweeper.board.cell.adjacentMines", { row, col, count });
                }

                // Assistance overlays only appear in labels when the player enabled that overlay.
                const overlayNotes: string[] = [];
                if (isHint) {
                  overlayNotes.push(
                    activeHint?.action === "flag"
                      ? t("game.mineSweeper.board.cell.overlayHintFlag")
                      : t("game.mineSweeper.board.cell.overlayHintSafe"),
                  );
                }
                if (isDeducedSafe)
                  overlayNotes.push(t("game.mineSweeper.board.cell.overlayDeducedSafe"));
                if (isDeducedMine)
                  overlayNotes.push(t("game.mineSweeper.board.cell.overlayDeducedMine"));
                if (!isRevealed && !isFlagged && prob !== undefined) {
                  overlayNotes.push(
                    t("game.mineSweeper.board.cell.overlayMineChance", {
                      pct: Math.round(prob * 100),
                    }),
                  );
                }
                if (isReplayAction) {
                  overlayNotes.push(t("game.mineSweeper.board.cell.overlayReplayAction"));
                }
                if (overlayNotes.length > 0) ariaLabel += `, ${overlayNotes.join(", ")}`;

                let cellClass = "ms-cell ";
                if (isDetonated) cellClass += "ms-cell-boom";
                else if (isRevealed || isRevealedMine) cellClass += "ms-cell-open";
                else if (isPressed) cellClass += "ms-cell-pressed";
                else cellClass += "ms-cell-covered";
                if (revealDelay !== undefined) cellClass += " ms-cell-just-revealed";
                if (isBoomPop) cellClass += " ms-cell-boom-pop";
                if (isChordOrigin) cellClass += " ms-cell-chord-origin";
                if (isDeducedSafe) cellClass += " ms-cell-safe";
                else if (isDeducedMine) cellClass += " ms-cell-mine";
                if (isHint) cellClass += " ms-hint-ring";

                const cellStyle: CSSProperties | undefined =
                  revealDelay !== undefined && revealDelay > 0
                    ? ({ "--ms-reveal-delay": `${revealDelay}ms` } as CSSProperties)
                    : undefined;

                return (
                  <button
                    key={idx}
                    type="button"
                    role="gridcell"
                    aria-colindex={x + 1}
                    data-cell-idx={idx}
                    data-replay-action={isReplayAction ? transition.actionKind : undefined}
                    disabled={isGameOver}
                    tabIndex={idx === focusIdx ? 0 : -1}
                    aria-label={ariaLabel}
                    style={cellStyle}
                    onPointerDown={(e) => handlePointerDown(e, idx)}
                    onPointerMove={handlePointerMove}
                    onPointerLeave={clearLongPress}
                    onPointerUp={(e) => handlePointerUp(e, idx)}
                    onKeyDown={(e) => handleKeyDown(e, idx)}
                    onFocus={() => setFocusIdx(idx)}
                    className={cellClass}
                  >
                    {isDetonated && <MineIcon detonated />}
                    {!isDetonated && isWrongFlag && <FlagIcon crossed />}
                    {!isDetonated && !isWrongFlag && isFlagged && (
                      <FlagIcon className={isNewlyFlagged ? "ms-flag-enter" : undefined} />
                    )}
                    {!isDetonated && isNewlyUnflagged && (
                      <FlagIcon key={`unflag-${transition.seq}`} className="ms-flag-exit" />
                    )}
                    {!isDetonated && isRevealedMine && <MineIcon />}
                    {!isDetonated && isRevealed && !isMine && count > 0 && (
                      <span className={cn("ms-cell-num", NUMBER_COLORS[count])}>{count}</span>
                    )}
                    {isReplayAction && (
                      <>
                        <span
                          aria-hidden="true"
                          className={cn(
                            "ms-action-ring",
                            transition.actionKind === "unflag" && "ms-action-ring-unflag",
                          )}
                        />
                        <span
                          key={`pulse-${transition.seq}`}
                          aria-hidden="true"
                          className="ms-action-pulse"
                        />
                      </>
                    )}
                    {!isRevealed && !isFlagged && !isRevealedMine && prob !== undefined && (
                      <span
                        className={cn(
                          "pointer-events-none text-[9px] font-semibold tracking-tighter",
                          prob === 0
                            ? "text-emerald-700 dark:text-emerald-300"
                            : prob === 1
                              ? "text-red-700 dark:text-red-300"
                              : "text-ink-secondary",
                        )}
                      >
                        {Math.round(prob * 100)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
