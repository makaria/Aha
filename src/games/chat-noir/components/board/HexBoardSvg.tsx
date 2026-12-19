import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import type { Translate } from "@/i18n/catalog.types";
import { useT } from "@/i18n/react";
import {
  SQRT3,
  hexBoardSize,
  hexPolygonPoints,
  hexToPixel,
  pixelToHex,
  toIndex,
  type CatThoughtTrace,
  type ChatNoirState,
  type Difficulty,
  type EscapeField,
  type GameStatus,
  type HexCoord,
  type WhatIfPreview,
} from "../../engine";
import { getGridNavTarget, GRID_NAV_KEYS } from "@/lib/rovingGrid";
import { getHeatmapMaxDist, resolveCellStyle } from "./boardModel";
import type { CellCenterRef, ChatNoirFocusRequest } from "./HexBoard";
import {
  escapeDirFor,
  hopDirFromDelta,
  isLeftward,
  type GridPitch,
  type HopDir,
} from "./catAnimation";
import { CatMindOverlay } from "./CatMindOverlay";
import type { MindPhase } from "../panels/CatMindPanel";
import { CatSprite, type CatHop } from "./CatSprite";

export interface HexBoardSvgProps {
  state: ChatNoirState;
  isDark: boolean;
  field: EscapeField;
  dagCells: Set<number>;
  whatIfPreview: WhatIfPreview | null;
  thoughtTrace: CatThoughtTrace | null;
  mindPhase: MindPhase;
  hintCellIdx: number | null;
  showHeatmap: boolean;
  showPaths: boolean;
  showCoords: boolean;
  onCellClick: (x: number, y: number) => void;
  onCellHover?: (x: number, y: number) => void;
  onCellLeave?: () => void;
  focusRequest?: ChatNoirFocusRequest | null;
  catRevealKey?: number;
  hideCat?: boolean;
  cellCenterRef?: CellCenterRef;
  wallsSnapKey?: number;
}

type AlgoTagKey =
  | "game.chatNoir.board.algoTag.easy"
  | "game.chatNoir.board.algoTag.normal"
  | "game.chatNoir.board.algoTag.hard";

const DIFFICULTY_ALGO_TAG_KEY: Record<Difficulty, AlgoTagKey> = {
  easy: "game.chatNoir.board.algoTag.easy",
  normal: "game.chatNoir.board.algoTag.normal",
  hard: "game.chatNoir.board.algoTag.hard",
};

function getHexRadius(cols: number): number {
  if (cols <= 12) return 22;
  if (cols <= 16) return 17;
  return 14;
}

function getCellAriaLabel(
  params: {
    x: number;
    y: number;
    isCat: boolean;
    isBlocked: boolean;
    status: GameStatus;
    dist: number;
  },
  t: Translate,
): string {
  const pos = t("game.chatNoir.board.cell.position", { row: params.y + 1, col: params.x + 1 });
  const distLabel = Number.isFinite(params.dist)
    ? t("game.chatNoir.board.cell.distSteps", { dist: params.dist })
    : t("game.chatNoir.board.cell.enclosed");

  if (params.isCat) {
    if (params.status === "lose") {
      return t("game.chatNoir.board.cell.catEscaped", { pos });
    }
    return t("game.chatNoir.board.cell.cat", { pos, dist: distLabel });
  }
  if (params.isBlocked) {
    return t("game.chatNoir.board.cell.blocked", { pos });
  }
  return t("game.chatNoir.board.cell.open", { pos, dist: distLabel });
}

function getWhatIfLabel(preview: WhatIfPreview, difficulty: Difficulty, t: Translate): string {
  if (preview.trapsCat) return t("game.chatNoir.board.whatIfTraps");
  if (preview.catEscapes) return t("game.chatNoir.board.whatIfEscapes");
  const algo = t(DIFFICULTY_ALGO_TAG_KEY[difficulty]);
  return t("game.chatNoir.board.whatIfDetail", {
    algo,
    steps: preview.mindSteps.length,
    routes: preview.nextRoutes,
  });
}

const TOUCH_LONG_PRESS_MS = 250;

function getStrokeWidth(isFocused: boolean, isHighlighted: boolean): number {
  if (isFocused) return 2.6;
  if (isHighlighted) return 2.3;
  return 1.25;
}

export function HexBoardSvg({
  state,
  isDark,
  field,
  dagCells,
  whatIfPreview,
  thoughtTrace,
  mindPhase,
  hintCellIdx,
  showHeatmap,
  showPaths,
  showCoords,
  onCellClick,
  onCellHover,
  onCellLeave,
  focusRequest,
  catRevealKey = 0,
  hideCat = false,
  cellCenterRef,
  wallsSnapKey = 1,
}: HexBoardSvgProps) {
  const t = useT();
  const { rows, cols, cat, blocked, status, difficulty, history, cursor } = state;
  const radius = getHexRadius(cols);
  const gap = 2.2;

  const { width, height } = useMemo(
    () => hexBoardSize(rows, cols, radius, gap),
    [rows, cols, radius],
  );
  const outerPoints = useMemo(() => hexPolygonPoints(radius), [radius]);
  const innerPoints = useMemo(() => hexPolygonPoints(radius * 0.62), [radius]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const instructionsId = useId();
  const [focusCell, setFocusCell] = useState<HexCoord>(cat);
  const [showKeyboardFocus, setShowKeyboardFocus] = useState(false);
  const [touchTarget, setTouchTarget] = useState<HexCoord | null>(null);
  const [touchTipVisible, setTouchTipVisible] = useState(false);
  const touchHandledRef = useRef(false);
  const activeTouchPointerIdRef = useRef<number | null>(null);
  const touchTimerRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const touchTargetRef = useRef<HexCoord | null>(null);
  const touchStartCoordRef = useRef<HexCoord | null>(null);
  const touchTipVisibleRef = useRef(false);

  const focusBoardKey = `${state.seed}:${rows}x${cols}`;
  const [prevFocusBoardKey, setPrevFocusBoardKey] = useState(focusBoardKey);
  if (focusBoardKey !== prevFocusBoardKey) {
    setPrevFocusBoardKey(focusBoardKey);
    setFocusCell({ x: Math.floor(cols / 2), y: Math.floor(rows / 2) });
    setShowKeyboardFocus(false);
  }

  useEffect(() => {
    return () => {
      if (touchTimerRef.current !== null) {
        window.clearTimeout(touchTimerRef.current);
      }
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!cellCenterRef) return;
    const resolve = (x: number, y: number) => {
      const svg = svgRef.current;
      const ctm = svg?.getScreenCTM();
      if (!svg || !ctm) return null;
      const { cx, cy } = hexToPixel(x, y, radius, gap);
      const pt = svg.createSVGPoint();
      pt.x = cx;
      pt.y = cy;
      const screen = pt.matrixTransform(ctm);
      return { x: screen.x, y: screen.y };
    };
    cellCenterRef.current = resolve;
    return () => {
      if (cellCenterRef.current === resolve) cellCenterRef.current = null;
    };
  }, [cellCenterRef, radius, gap]);

  const catIdx = toIndex(cat.x, cat.y, cols);
  const catPx = useMemo(() => hexToPixel(cat.x, cat.y, radius, gap), [cat.x, cat.y, radius]);
  const lastEntry = cursor > 0 ? history[cursor - 1] : undefined;
  const lastBlockedIdx = lastEntry ? lastEntry.blockedCell : -1;
  const maxDist = getHeatmapMaxDist(rows, cols);

  const pitch: GridPitch = useMemo(
    () => ({ col: SQRT3 * radius + gap, row: 1.5 * radius + gap * (SQRT3 / 2) }),
    [radius],
  );

  const { lastHopDir, facingLeft } = useMemo(() => {
    let dir: HopDir | null = null;
    for (let i = Math.min(cursor, history.length) - 1; i >= 0; i--) {
      const entry = history[i];
      if (entry?.catAfter) {
        const prevPx = hexToPixel(entry.catBefore.x, entry.catBefore.y, radius, gap);
        const nextPx = hexToPixel(entry.catAfter.x, entry.catAfter.y, radius, gap);
        dir = hopDirFromDelta(nextPx.cx - prevPx.cx, nextPx.cy - prevPx.cy);
        break;
      }
    }
    return {
      lastHopDir: dir,
      facingLeft: dir ? isLeftward(dir) : true,
    };
  }, [cursor, history, radius]);

  const escapeDir = useMemo(
    () => escapeDirFor(cat, rows, cols, lastHopDir, facingLeft),
    [cat, rows, cols, lastHopDir, facingLeft],
  );

  const boardKey = `${state.seed}:${difficulty}:${rows}x${cols}`;
  const [moveTrack, setMoveTrack] = useState<{
    boardKey: string;
    cursor: number;
    hop: CatHop | null;
  }>(() => ({ boardKey, cursor, hop: null }));

  let activeHop = moveTrack.boardKey === boardKey ? moveTrack.hop : null;
  if (moveTrack.boardKey !== boardKey || moveTrack.cursor !== cursor) {
    let nextHop: CatHop | null = null;
    if (moveTrack.boardKey === boardKey && cursor === moveTrack.cursor + 1 && lastEntry?.catAfter) {
      const fromPx = hexToPixel(lastEntry.catBefore.x, lastEntry.catBefore.y, radius, gap);
      const toPx = hexToPixel(lastEntry.catAfter.x, lastEntry.catAfter.y, radius, gap);
      nextHop = {
        key: `${boardKey}-${cursor}-${lastEntry.blockedCell}`,
        dir: hopDirFromDelta(toPx.cx - fromPx.cx, toPx.cy - fromPx.cy),
        fromCx: fromPx.cx,
        fromCy: fromPx.cy,
      };
    }
    activeHop = nextHop;
    setMoveTrack({ boardKey, cursor, hop: nextHop });
  }

  const resolveTouchHex = (e: PointerEvent<SVGSVGElement>): HexCoord | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const local = pt.matrixTransform(ctm.inverse());
    const coord = pixelToHex(local.x, local.y, rows, cols, radius, gap);
    if (!coord) return null;
    const idx = toIndex(coord.x, coord.y, cols);
    if (blocked[idx] === 1 || idx === catIdx) return null;
    return coord;
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType !== "touch" || status !== "playing") return;
    if (activeTouchPointerIdRef.current !== null) return;
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    clearLongPressTimer();
    e.currentTarget.setPointerCapture(e.pointerId);
    activeTouchPointerIdRef.current = e.pointerId;
    touchHandledRef.current = true;
    const coord = resolveTouchHex(e);
    touchStartCoordRef.current = coord;
    touchTargetRef.current = coord;
    touchTipVisibleRef.current = false;
    setTouchTarget(coord);
    setTouchTipVisible(false);

    if (coord) {
      longPressTimerRef.current = window.setTimeout(() => {
        longPressTimerRef.current = null;
        touchTipVisibleRef.current = true;
        setTouchTipVisible(true);
        const cur = touchTargetRef.current;
        if (cur) onCellHover?.(cur.x, cur.y);
      }, TOUCH_LONG_PRESS_MS);
    }
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (
      e.pointerType !== "touch" ||
      !touchHandledRef.current ||
      activeTouchPointerIdRef.current !== e.pointerId ||
      status !== "playing"
    ) {
      return;
    }
    const coord = resolveTouchHex(e);
    touchTargetRef.current = coord;
    setTouchTarget(coord);

    const start = touchStartCoordRef.current;
    const movedToAnotherHex = !coord || !start || coord.x !== start.x || coord.y !== start.y;
    if (!touchTipVisibleRef.current && movedToAnotherHex) {
      clearLongPressTimer();
      touchTipVisibleRef.current = true;
      setTouchTipVisible(true);
    }

    if (touchTipVisibleRef.current) {
      if (coord) onCellHover?.(coord.x, coord.y);
      else onCellLeave?.();
    }
  };

  const handlePointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (
      e.pointerType !== "touch" ||
      !touchHandledRef.current ||
      activeTouchPointerIdRef.current !== e.pointerId
    ) {
      return;
    }
    activeTouchPointerIdRef.current = null;
    clearLongPressTimer();
    const coord = resolveTouchHex(e);
    touchStartCoordRef.current = null;
    touchTargetRef.current = null;
    touchTipVisibleRef.current = false;
    setTouchTarget(null);
    setTouchTipVisible(false);
    onCellLeave?.();
    if (coord && status === "playing") {
      onCellClick(coord.x, coord.y);
    }
    touchTimerRef.current = window.setTimeout(() => {
      touchHandledRef.current = false;
      touchTimerRef.current = null;
    }, 60);
  };

  const handlePointerCancel = (e?: PointerEvent<SVGSVGElement>) => {
    if (
      e &&
      activeTouchPointerIdRef.current !== null &&
      activeTouchPointerIdRef.current !== e.pointerId
    ) {
      return;
    }
    activeTouchPointerIdRef.current = null;
    if (touchTimerRef.current !== null) {
      window.clearTimeout(touchTimerRef.current);
      touchTimerRef.current = null;
    }
    clearLongPressTimer();
    touchStartCoordRef.current = null;
    touchTargetRef.current = null;
    touchTipVisibleRef.current = false;
    setTouchTarget(null);
    setTouchTipVisible(false);
    touchHandledRef.current = false;
    onCellLeave?.();
  };

  const handleLostPointerCapture = (e: PointerEvent<SVGSVGElement>) => {
    // Only cancel if pointerup did not already complete and clear activeTouchPointerIdRef.
    if (activeTouchPointerIdRef.current === e.pointerId) {
      handlePointerCancel(e);
    }
  };

  const moveFocus = (nx: number, ny: number, scroll = false) => {
    const cx = Math.max(0, Math.min(cols - 1, nx));
    const cy = Math.max(0, Math.min(rows - 1, ny));
    setFocusCell({ x: cx, y: cy });
    const target = svgRef.current?.querySelector<SVGGElement>(
      `[data-cell-idx="${toIndex(cx, cy, cols)}"]`,
    );
    target?.focus();
    setShowKeyboardFocus(true);
    if (scroll) target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  useEffect(() => {
    if (!focusRequest) return;
    const idx = Math.max(0, Math.min(focusRequest.idx, rows * cols - 1));
    moveFocus(idx % cols, Math.floor(idx / cols), true);
    // Only re-run when a new focus request arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest?.nonce]);

  const hideCellLabelsForMindPhase1 = Boolean(thoughtTrace && mindPhase === 1);

  return (
    <div className="relative flex w-full flex-col items-center justify-center">
      <p id={instructionsId} className="sr-only">
        {t("game.chatNoir.board.srInstructions", { rows, cols })}
      </p>
      {touchTipVisible && touchTarget && (
        <div className="pointer-events-none absolute top-1 z-10 rounded-full bg-slate-900/90 px-3 py-1 text-xs font-medium text-white shadow-md">
          R{touchTarget.y + 1} · C{touchTarget.x + 1}
          {whatIfPreview
            ? ` · ${getWhatIfLabel(whatIfPreview, difficulty, t)}`
            : t("game.chatNoir.board.releaseToPlace")}
        </div>
      )}

      {!(touchTipVisible && touchTarget) && whatIfPreview && (
        <div className="pointer-events-none absolute top-1 z-10 rounded-full bg-slate-900/85 px-3 py-1 text-xs font-medium text-white shadow-md">
          {getWhatIfLabel(whatIfPreview, difficulty, t)}
        </div>
      )}

      <svg
        ref={svgRef}
        role="grid"
        aria-rowcount={rows}
        aria-colcount={cols}
        aria-describedby={instructionsId}
        aria-label={t("game.chatNoir.board.ariaLabel", {
          title: t("game.chatNoir.meta.title"),
          rows,
          cols,
        })}
        viewBox={`-10 -18 ${width + 20} ${height + 28}`}
        className="max-h-[calc(100dvh-16rem)] w-full max-w-[min(100%,calc((100dvh-16rem)*1.12))] overflow-visible touch-none select-none sm:max-h-[calc(100dvh-14.5rem)] sm:max-w-[min(100%,calc((100dvh-14.5rem)*1.12))]"
        onMouseLeave={onCellLeave}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handleLostPointerCapture}
      >
        <defs>
          <pattern
            id="blocked-hatch"
            width="6"
            height="6"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2="6"
              stroke={isDark ? "#334155" : "#475569"}
              strokeWidth="1.5"
            />
          </pattern>
        </defs>

        {Array.from({ length: rows }, (_, y) => (
          <g key={y} role="row" aria-rowindex={y + 1}>
            {Array.from({ length: cols }, (_, x) => {
              const idx = y * cols + x;
              const { cx, cy } = hexToPixel(x, y, radius, gap);
              const isCat = idx === catIdx;
              const isBlocked = blocked[idx] === 1;
              const isLastMove = idx === lastBlockedIdx;
              const isHint = idx === hintCellIdx && !isBlocked && !isCat;
              const isTouchTarget =
                touchTipVisible &&
                touchTarget !== null &&
                touchTarget.x === x &&
                touchTarget.y === y;
              const isWhatIfNext = whatIfPreview !== null && idx === whatIfPreview.nextCatIdx;
              const isPath = showPaths && dagCells.has(idx);
              const isFocused = focusCell.x === x && focusCell.y === y;
              const isFocusRingVisible = showKeyboardFocus && isFocused;
              const dist = field.dist[idx];

              const { fill, stroke } = resolveCellStyle({
                idx,
                isBlocked,
                isCat,
                isLastMove,
                isHint,
                isTouchTarget,
                isPath,
                whatIfPreview,
                showHeatmap,
                status,
                dist,
                maxDist,
                isDark,
              });

              const baseLabel = getCellAriaLabel({ x, y, isCat, isBlocked, status, dist }, t);
              const overlayNotes: string[] = [];
              if (isHint) overlayNotes.push(t("game.chatNoir.board.cell.overlayHint"));
              if (isLastMove) overlayNotes.push(t("game.chatNoir.board.cell.overlayLastMove"));
              if (isPath) overlayNotes.push(t("game.chatNoir.board.cell.overlayPath"));
              if (isWhatIfNext) overlayNotes.push(t("game.chatNoir.board.cell.overlayWhatIfNext"));
              if (whatIfPreview && whatIfPreview.hoverIdx === idx) {
                overlayNotes.push(
                  t("game.chatNoir.board.cell.overlayWhatIf", {
                    detail: getWhatIfLabel(whatIfPreview, difficulty, t),
                  }),
                );
              }
              const ariaLabel =
                overlayNotes.length > 0 ? `${baseLabel}, ${overlayNotes.join(", ")}` : baseLabel;
              const clickable = status === "playing" && !isBlocked && !isCat;

              return (
                <g
                  key={`${idx}-${wallsSnapKey}`}
                  data-cell-idx={idx}
                  role="gridcell"
                  aria-colindex={x + 1}
                  tabIndex={isFocused ? 0 : -1}
                  aria-label={ariaLabel}
                  aria-disabled={!clickable}
                  transform={`translate(${cx.toFixed(2)}, ${cy.toFixed(2)})`}
                  className="cn-cell"
                  onClick={() => {
                    if (touchHandledRef.current) return;
                    setShowKeyboardFocus(false);
                    if (clickable) onCellClick(x, y);
                  }}
                  onMouseEnter={
                    onCellHover
                      ? () => (clickable ? onCellHover(x, y) : onCellLeave?.())
                      : undefined
                  }
                  onFocus={(e) => {
                    setFocusCell({ x, y });
                    const focusVisible = e.currentTarget.matches(":focus-visible");
                    setShowKeyboardFocus((prev) => prev || focusVisible);
                    if (clickable) onCellHover?.(x, y);
                  }}
                  onBlur={() => {
                    setShowKeyboardFocus(false);
                    onCellLeave?.();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      if (clickable) {
                        e.preventDefault();
                        onCellClick(x, y);
                      }
                      return;
                    }
                    if (e.metaKey || e.altKey) return;
                    const isHomeEnd = e.key === "Home" || e.key === "End";
                    if (e.ctrlKey && !isHomeEnd) return;
                    if (!GRID_NAV_KEYS.includes(e.key)) return;
                    const target = getGridNavTarget(e.key, idx, rows, cols, {
                      ctrlKey: e.ctrlKey,
                    });
                    if (target !== null) {
                      e.preventDefault();
                      moveFocus(target % cols, Math.floor(target / cols));
                    }
                  }}
                >
                  <g className={isLastMove ? "animate-wall-pop" : undefined}>
                    <polygon
                      points={outerPoints}
                      fill={fill}
                      stroke={isFocusRingVisible ? (isDark ? "#60a5fa" : "#2563eb") : stroke}
                      strokeWidth={getStrokeWidth(
                        isFocusRingVisible,
                        isCat || isLastMove || isHint || isTouchTarget || isWhatIfNext,
                      )}
                      className="cn-hex"
                    />
                    {isBlocked && (
                      <>
                        <polygon points={outerPoints} fill="url(#blocked-hatch)" opacity={0.55} />
                        <polygon
                          points={innerPoints}
                          fill="none"
                          stroke="#64748b"
                          strokeWidth={1.1}
                          opacity={0.75}
                        />
                      </>
                    )}
                  </g>

                  {isHint && (
                    <polygon
                      points={innerPoints}
                      fill="none"
                      stroke="#7c3aed"
                      strokeWidth={2}
                      className="animate-hint-pulse pointer-events-none"
                    />
                  )}

                  {!hideCellLabelsForMindPhase1 && !isCat && showCoords && (
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={radius * 0.42}
                      fill={isBlocked || isDark ? "#cbd5e1" : "#334155"}
                      className="cn-cell-label"
                    >
                      {x + 1},{y + 1}
                    </text>
                  )}
                  {!hideCellLabelsForMindPhase1 &&
                    !isCat &&
                    !isBlocked &&
                    !showCoords &&
                    showHeatmap &&
                    Number.isFinite(dist) && (
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={radius * 0.48}
                        fill={isDark ? "#f8fafc" : "#1e293b"}
                        className="cn-cell-label cn-cell-dist"
                      >
                        {dist}
                      </text>
                    )}
                </g>
              );
            })}
          </g>
        ))}

        {thoughtTrace && (
          <g aria-hidden="true">
            <CatMindOverlay
              trace={thoughtTrace}
              phase={mindPhase}
              catIdx={catIdx}
              catPx={catPx}
              cols={cols}
              radius={radius}
              gap={gap}
              outerPoints={outerPoints}
              isDark={isDark}
            />
          </g>
        )}

        {!hideCat && (
          <g key={catRevealKey} className={catRevealKey > 0 ? "animate-cat-reveal" : undefined}>
            <CatSprite
              cx={catPx.cx}
              cy={catPx.cy}
              pitch={pitch}
              uiScale={radius / 22}
              status={status}
              facingLeft={facingLeft}
              hop={activeHop}
              escapeDir={escapeDir}
            />
          </g>
        )}
      </svg>
    </div>
  );
}
