import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/primitives/Button";
import { useDevicePixelRatio } from "@/hooks/useDevicePixelRatio";
import { useT } from "@/i18n/react";
import { vibrate } from "@/lib/haptics";
import {
  resolveFlagIntent,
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

export interface MineBoardCanvasProps {
  state: MineSweeperState;
  mode: InteractionMode;
  isDark: boolean;
  analysis: SolverAnalysis | null;
  activeHint: SolverHint | null;
  showProbabilities: boolean;
  showDeduced: boolean;
  showReplayAction?: boolean;
  onReveal: (idx: number) => void;
  onFlag: (idx: number) => void;
  onChord: (idx: number) => void;
}

const CELL_SIZE = 28;
const ANIM_DURATION_MS = 240;
const NUM_LIGHT = [
  "",
  "#1d4ed8",
  "#15803d",
  "#dc2626",
  "#4338ca",
  "#991b1b",
  "#0f766e",
  "#1e293b",
  "#475569",
];
const NUM_DARK = [
  "",
  "#60a5fa",
  "#4ade80",
  "#f87171",
  "#818cf8",
  "#fca5a5",
  "#2dd4bf",
  "#e2e8f0",
  "#94a3b8",
];

export function MineBoardCanvas({
  state,
  mode,
  isDark,
  analysis,
  activeHint,
  showProbabilities,
  showDeduced,
  showReplayAction = false,
  onReveal,
  onFlag,
  onChord,
}: MineBoardCanvasProps) {
  const t = useT();
  const { rows, cols, mines, counts, revealed, flagged, status, explodedIdx } = state;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dpr = Math.min(useDevicePixelRatio(), 2);
  const [viewport, setViewport] = useState({ width: 640, height: 480, measured: false });
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });
  const framedBoardKeyRef = useRef<string | null>(null);
  const prevViewportRef = useRef<{ width: number; height: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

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

  const animStartRef = useRef<number | null>(null);
  const animSeqRef = useRef<number>(-1);
  const dragRef = useRef<{
    active: boolean;
    sx: number;
    sy: number;
    cx: number;
    cy: number;
    moved: boolean;
  }>({
    active: false,
    sx: 0,
    sy: 0,
    cx: 0,
    cy: 0,
    moved: false,
  });

  const clearLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearLongPress, [clearLongPress]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(320, Math.min(540, Math.floor(w * 0.72)));
      setViewport((prev) =>
        prev.measured && prev.width === w && prev.height === h
          ? prev
          : { width: w, height: h, measured: true },
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fitBoard = useCallback(() => {
    const bw = cols * CELL_SIZE;
    const bh = rows * CELL_SIZE;
    const z = Math.max(
      0.35,
      Math.min(1.1, Math.min((viewport.width - 16) / bw, (viewport.height - 16) / bh)),
    );
    setCamera({
      zoom: z,
      x: (viewport.width - bw * z) / 2,
      y: (viewport.height - bh * z) / 2,
    });
  }, [cols, rows, viewport.width, viewport.height]);

  useEffect(() => {
    if (!viewport.measured) return;
    const boardKey = `${state.seed}:${rows}x${cols}`;
    if (framedBoardKeyRef.current !== boardKey) {
      framedBoardKeyRef.current = boardKey;
      prevViewportRef.current = { width: viewport.width, height: viewport.height };
      fitBoard();
      return;
    }

    const prev = prevViewportRef.current;
    if (prev && (prev.width !== viewport.width || prev.height !== viewport.height)) {
      const dx = (viewport.width - prev.width) / 2;
      const dy = (viewport.height - prev.height) / 2;
      prevViewportRef.current = { width: viewport.width, height: viewport.height };
      setCamera((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
    }
  }, [state.seed, rows, cols, viewport.measured, viewport.width, viewport.height, fitBoard]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasForwardDiff =
      transition.revealedDelays.size > 0 ||
      transition.newlyFlagged.size > 0 ||
      transition.newlyUnflagged.size > 0 ||
      transition.chordOriginIdx >= 0 ||
      transition.justExplodedIdx >= 0;
    const hasActiveAnim =
      !prefersReducedMotion &&
      transition.seq > 0 &&
      (hasForwardDiff || (showReplayAction && transition.actionIdx >= 0));

    if (animSeqRef.current !== transition.seq) {
      animSeqRef.current = transition.seq;
      animStartRef.current = hasActiveAnim ? performance.now() : null;
    }

    let frameId = 0;

    const draw = (now: number) => {
      const animElapsed =
        hasActiveAnim && animStartRef.current !== null
          ? now - animStartRef.current
          : ANIM_DURATION_MS;
      const animActive = hasActiveAnim && animElapsed < ANIM_DURATION_MS;

      const pw = Math.floor(viewport.width * dpr);
      const ph = Math.floor(viewport.height * dpr);
      if (canvas.width !== pw || canvas.height !== ph) {
        canvas.width = pw;
        canvas.height = ph;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, viewport.width, viewport.height);
      ctx.save();
      ctx.translate(camera.x, camera.y);
      ctx.scale(camera.zoom, camera.zoom);

      const minCol = Math.max(0, Math.floor(-camera.x / (camera.zoom * CELL_SIZE)) - 1);
      const maxCol = Math.min(
        cols - 1,
        Math.ceil((viewport.width - camera.x) / (camera.zoom * CELL_SIZE)) + 1,
      );
      const minRow = Math.max(0, Math.floor(-camera.y / (camera.zoom * CELL_SIZE)) - 1);
      const maxRow = Math.min(
        rows - 1,
        Math.ceil((viewport.height - camera.y) / (camera.zoom * CELL_SIZE)) + 1,
      );

      const nums = isDark ? NUM_DARK : NUM_LIGHT;
      const coverBg = isDark ? "#334155" : "#e2e8f0";
      const openBg = isDark ? "#181c22" : "#f8fafc";
      const pressedBg = isDark ? "#252b36" : "#c5cbd3";
      const lineCol = isDark ? "#2a313c" : "#cbd5e1";
      const actionColor = isDark ? "#fbbf24" : "#d97706";

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (let y = minRow; y <= maxRow; y++) {
        for (let x = minCol; x <= maxCol; x++) {
          const idx = y * cols + x;
          const px = x * CELL_SIZE;
          const py = y * CELL_SIZE;
          const isRev = revealed[idx] === 1;
          const isFlg = flagged[idx] === 1;
          const isMine = mines[idx] === 1;
          const isDet = idx === explodedIdx;

          const isWrongFlag = status === "lose" && isFlg && !isMine;
          let fill = isRev || (status === "lose" && isMine && !isFlg) ? openBg : coverBg;
          if (isDet) fill = "#dc2626";
          else if (showDeduced && !isRev && !isFlg && analysis?.safeCells.has(idx)) {
            fill = isDark ? "#14532d" : "#dcfce7";
          } else if (showDeduced && !isRev && !isFlg && analysis?.mineCells.has(idx)) {
            fill = isDark ? "#7f1d1d" : "#fee2e2";
          }

          const revealDelay =
            animActive && isRev && !isDet ? transition.revealedDelays.get(idx) : undefined;
          const revealT =
            revealDelay !== undefined
              ? Math.max(0, Math.min(1, (animElapsed - revealDelay) / 160))
              : 1;
          const isChordFlash = animActive && transition.chordOriginIdx === idx && isRev;

          if (revealDelay !== undefined && revealT < 1) {
            fill = pressedBg;
          } else if (isChordFlash && animElapsed < 140) {
            fill = pressedBg;
          }

          ctx.fillStyle = fill;
          ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
          ctx.strokeStyle = lineCol;
          ctx.lineWidth = 1;
          ctx.strokeRect(px + 0.5, py + 0.5, CELL_SIZE - 1, CELL_SIZE - 1);

          if (activeHint?.cellIdx === idx) {
            ctx.strokeStyle = isDark ? "#a78bfa" : "#7c3aed";
            ctx.lineWidth = 2.5;
            ctx.strokeRect(px + 2, py + 2, CELL_SIZE - 4, CELL_SIZE - 4);
          }

          if (isDet || (status === "lose" && isMine && !isFlg)) {
            ctx.fillStyle = isDet ? "#ffffff" : isDark ? "#f8fafc" : "#0f172a";
            ctx.beginPath();
            ctx.arc(px + CELL_SIZE / 2, py + CELL_SIZE / 2, 6, 0, Math.PI * 2);
            ctx.fill();
          } else if (isFlg) {
            let flagScale = 1;
            if (animActive && transition.newlyFlagged.has(idx)) {
              const p = Math.min(1, animElapsed / 180);
              flagScale = p < 0.65 ? 0.35 + (p / 0.65) * 0.79 : 1.14 - ((p - 0.65) / 0.35) * 0.14;
            }
            ctx.save();
            ctx.translate(px + CELL_SIZE / 2, py + CELL_SIZE / 2);
            ctx.scale(flagScale, flagScale);
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.moveTo(-4, -7);
            ctx.lineTo(7, -3);
            ctx.lineTo(-4, 1);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
            if (isWrongFlag) {
              ctx.strokeStyle = isDark ? "#f87171" : "#dc2626";
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(px + 5, py + 5);
              ctx.lineTo(px + CELL_SIZE - 5, py + CELL_SIZE - 5);
              ctx.moveTo(px + CELL_SIZE - 5, py + 5);
              ctx.lineTo(px + 5, py + CELL_SIZE - 5);
              ctx.stroke();
            }
          } else if (animActive && transition.newlyUnflagged.has(idx)) {
            const p = Math.min(1, animElapsed / 180);
            ctx.save();
            ctx.globalAlpha = 1 - p;
            ctx.translate(px + CELL_SIZE / 2, py + CELL_SIZE / 2 - 6 * p);
            ctx.scale(1 - 0.55 * p, 1 - 0.55 * p);
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.moveTo(-4, -7);
            ctx.lineTo(7, -3);
            ctx.lineTo(-4, 1);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          } else if (isRev && counts[idx] > 0) {
            ctx.save();
            if (revealDelay !== undefined && revealT < 1) {
              ctx.globalAlpha = 0.25 + 0.75 * revealT;
            }
            ctx.font = "700 14px ui-monospace, monospace";
            ctx.fillStyle = nums[counts[idx]];
            ctx.fillText(String(counts[idx]), px + CELL_SIZE / 2, py + CELL_SIZE / 2 + 1);
            ctx.restore();
          } else if (showProbabilities && !isRev && !isFlg) {
            const p = analysis?.probabilities.get(idx);
            if (p !== undefined) {
              ctx.font = "600 9px ui-monospace, monospace";
              ctx.fillStyle = isDark ? "#cbd5e1" : "#334155";
              ctx.fillText(
                String(Math.round(p * 100)),
                px + CELL_SIZE / 2,
                py + CELL_SIZE / 2 + 0.5,
              );
            }
          }

          if (showReplayAction && transition.actionIdx === idx && transition.actionKind !== null) {
            ctx.save();
            ctx.strokeStyle = actionColor;
            ctx.lineWidth = 2.5;
            if (transition.actionKind === "unflag") {
              ctx.setLineDash([4, 3]);
            }
            ctx.strokeRect(px + 1.5, py + 1.5, CELL_SIZE - 3, CELL_SIZE - 3);
            if (animActive) {
              const p = Math.min(1, animElapsed / ANIM_DURATION_MS);
              ctx.setLineDash([]);
              ctx.globalAlpha = (1 - p) * 0.75;
              const inset = 6 - 4 * p;
              ctx.lineWidth = 2;
              ctx.strokeRect(px + inset, py + inset, CELL_SIZE - inset * 2, CELL_SIZE - inset * 2);
            }
            ctx.restore();
          }
        }
      }

      ctx.restore();
      if (animActive) {
        frameId = window.requestAnimationFrame(draw);
      }
    };

    frameId = window.requestAnimationFrame(draw);

    return () => window.cancelAnimationFrame(frameId);
  }, [
    analysis,
    activeHint,
    camera,
    cols,
    counts,
    dpr,
    explodedIdx,
    flagged,
    isDark,
    mines,
    revealed,
    rows,
    showDeduced,
    showProbabilities,
    showReplayAction,
    status,
    transition,
    viewport.height,
    viewport.width,
  ]);

  const hitCell = (clientX: number, clientY: number): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? viewport.width / rect.width : 1;
    const scaleY = rect.height > 0 ? viewport.height / rect.height : 1;
    const wx = ((clientX - rect.left) * scaleX - camera.x) / camera.zoom;
    const wy = ((clientY - rect.top) * scaleY - camera.y) / camera.zoom;
    const x = Math.floor(wx / CELL_SIZE);
    const y = Math.floor(wy / CELL_SIZE);
    if (x < 0 || x >= cols || y < 0 || y >= rows) return null;
    return y * cols + x;
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <canvas
        ref={canvasRef}
        style={{ height: viewport.height }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          clearLongPress();
          longPressFiredRef.current = false;
          if (e.button === 2) {
            const idx = hitCell(e.clientX, e.clientY);
            if (idx !== null && resolveFlagIntent(state, idx)) onFlag(idx);
            return;
          }
          dragRef.current = {
            active: true,
            sx: e.clientX,
            sy: e.clientY,
            cx: camera.x,
            cy: camera.y,
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);

          if (e.pointerType === "touch" && status !== "win" && status !== "lose") {
            const idx = hitCell(e.clientX, e.clientY);
            if (idx !== null && resolveFlagIntent(state, idx)) {
              longPressTimerRef.current = window.setTimeout(() => {
                longPressFiredRef.current = true;
                dragRef.current.active = false;
                vibrate(12);
                onFlag(idx);
              }, 280);
            }
          }
        }}
        onPointerMove={(e) => {
          const d = dragRef.current;
          if (!d.active) return;
          const dx = e.clientX - d.sx;
          const dy = e.clientY - d.sy;
          if (Math.hypot(dx, dy) > 6) {
            d.moved = true;
            clearLongPress();
          }
          if (d.moved) {
            setCamera((prev) => ({ ...prev, x: d.cx + dx, y: d.cy + dy }));
          }
        }}
        onPointerUp={(e) => {
          clearLongPress();
          const d = dragRef.current;
          dragRef.current.active = false;
          if (longPressFiredRef.current) {
            longPressFiredRef.current = false;
            return;
          }
          if (!d.moved && e.button === 0) {
            const idx = hitCell(e.clientX, e.clientY);
            if (idx === null) return;
            const action = resolveTapIntent(state, mode, idx);
            if (action === "reveal") onReveal(idx);
            else if (action === "flag") onFlag(idx);
            else if (action === "chord") onChord(idx);
          }
        }}
        onPointerCancel={() => {
          clearLongPress();
          dragRef.current.active = false;
          longPressFiredRef.current = false;
        }}
        onLostPointerCapture={() => {
          clearLongPress();
          dragRef.current.active = false;
        }}
        className="block w-full cursor-pointer rounded-xl border border-line bg-subtle touch-none"
      />
      <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-lg border border-line bg-surface/90 p-1 shadow-xs backdrop-blur">
        <Button
          variant="ghost"
          className="px-2 py-0.5 text-xs"
          onClick={() => setCamera((c) => ({ ...c, zoom: Math.min(2.2, c.zoom * 1.2) }))}
          aria-label={t("game.mineSweeper.board.zoomIn")}
        >
          +
        </Button>
        <Button
          variant="ghost"
          className="px-2 py-0.5 text-xs"
          onClick={() => setCamera((c) => ({ ...c, zoom: Math.max(0.3, c.zoom / 1.2) }))}
          aria-label={t("game.mineSweeper.board.zoomOut")}
        >
          −
        </Button>
        <Button variant="ghost" className="px-2 py-0.5 text-xs" onClick={fitBoard}>
          Fit
        </Button>
      </div>
    </div>
  );
}
