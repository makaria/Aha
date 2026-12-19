import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/primitives/Button";
import { useDevicePixelRatio } from "@/hooks/useDevicePixelRatio";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useT } from "@/i18n/react";
import catPawUrl from "../../assets/cat-paw.svg";
import {
  hexBoardSize,
  hexToPixel,
  pixelToHex,
  toIndex,
  type ChatNoirState,
  type EscapeField,
} from "../../engine";
import { getHeatmapMaxDist, resolveCellStyle } from "./boardModel";
import { hopDirFromDelta, isLeftward, spriteScale, type GridPitch } from "./catAnimation";
import { CAT_PALETTE_DARK, CAT_PALETTE_LIGHT, drawCatFrame } from "./catDraw";
import type { CellCenterRef } from "./HexBoard";
import { CAT_REST, CAT_TRAPPED } from "./catFrames";

export interface HexBoardCanvasProps {
  state: ChatNoirState;
  isDark: boolean;
  field: EscapeField;
  dagCells: Set<number>;
  hintCellIdx: number | null;
  showHeatmap: boolean;
  showPaths: boolean;
  onCellClick: (x: number, y: number) => void;
  catRevealKey?: number;
  hideCat?: boolean;
  cellCenterRef?: CellCenterRef;
}

const CAT_REVEAL_MS = 600;
const HEX_RADIUS = 16;
const HEX_GAP = 2;
const HEX_STEP_X = Math.sqrt(3) * HEX_RADIUS + HEX_GAP;
const HEX_STEP_Y = 1.5 * HEX_RADIUS + HEX_GAP * (Math.sqrt(3) / 2);
const HEX_HALF_W = HEX_RADIUS * (Math.sqrt(3) / 2);
const CANVAS_PITCH: GridPitch = { col: HEX_STEP_X, row: HEX_STEP_Y };
const CAT_SCALE = spriteScale(CANVAS_PITCH);

const UNIT_HEX_COS = Array.from({ length: 6 }, (_, i) => Math.cos((Math.PI / 180) * (60 * i - 30)));
const UNIT_HEX_SIN = Array.from({ length: 6 }, (_, i) => Math.sin((Math.PI / 180) * (60 * i - 30)));

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const px = cx + r * UNIT_HEX_COS[i];
    const py = cy + r * UNIT_HEX_SIN[i];
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function loadSpriteImage(url: string, onLoad: () => void): HTMLImageElement | null {
  if (typeof Image === "undefined") return null;
  const img = new Image();
  img.onload = onLoad;
  img.src = url;
  return img;
}

export function HexBoardCanvas({
  state,
  isDark,
  field,
  dagCells,
  hintCellIdx,
  showHeatmap,
  showPaths,
  onCellClick,
  catRevealKey = 0,
  hideCat = false,
  cellCenterRef,
}: HexBoardCanvasProps) {
  const t = useT();
  const { rows, cols, cat, blocked, status, history, cursor } = state;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const dpr = useDevicePixelRatio();
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [catReveal, setCatReveal] = useState<{ key: number; progress: number }>({
    key: catRevealKey,
    progress: 1,
  });
  if (catReveal.key !== catRevealKey) {
    setCatReveal({
      key: catRevealKey,
      progress: catRevealKey > 0 && !reduceMotion ? 0 : 1,
    });
  }
  const catRevealId = catReveal.key;

  useEffect(() => {
    if (catRevealId <= 0) return;
    if (reduceMotion) {
      setCatReveal((prev) => (prev.key === catRevealId ? { key: prev.key, progress: 1 } : prev));
      return;
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / CAT_REVEAL_MS);
      setCatReveal((prev) => (prev.key === catRevealId ? { key: prev.key, progress: p } : prev));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [catRevealId, reduceMotion]);
  const [viewport, setViewport] = useState({ width: 640, height: 480, measured: false });
  const [camera, setCamera] = useState({ x: 0, y: 0, zoom: 1 });

  useEffect(() => {
    if (!cellCenterRef) return;
    const resolve = (x: number, y: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const { cx, cy } = hexToPixel(x, y, HEX_RADIUS, HEX_GAP);
      return {
        x: rect.left + (camera.x + cx * camera.zoom) * (rect.width / viewport.width),
        y: rect.top + (camera.y + cy * camera.zoom) * (rect.height / viewport.height),
      };
    };
    cellCenterRef.current = resolve;
    return () => {
      if (cellCenterRef.current === resolve) cellCenterRef.current = null;
    };
  }, [cellCenterRef, camera, viewport.width, viewport.height]);
  const [spriteReadyTick, setSpriteReadyTick] = useState(0);
  const framedBoardKeyRef = useRef<string | null>(null);
  const prevViewportRef = useRef<{ width: number; height: number } | null>(null);
  const catRef = useRef(cat);
  catRef.current = cat;

  // Preload paw print sprite for the escaped state.
  const pawRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    const bump = () => setSpriteReadyTick((n) => n + 1);
    const paw = loadSpriteImage(catPawUrl, bump);
    pawRef.current = paw;

    return () => {
      if (paw) paw.onload = null;
    };
  }, []);

  // Unified multi-pointer tracking: handles single-finger pan, tap, and 2-finger pinch around midpoint.
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef<{
    mode: "idle" | "pan" | "pinch";
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    moved: boolean;
    pinchDist: number;
    pinchZoom: number;
    pinchMidWorldX: number;
    pinchMidWorldY: number;
  }>({
    mode: "idle",
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
    moved: false,
    pinchDist: 0,
    pinchZoom: 1,
    pinchMidWorldX: 0,
    pinchMidWorldY: 0,
  });

  const centerOnCat = useCallback(
    (zoomOverride?: number) => {
      const { cx, cy } = hexToPixel(cat.x, cat.y, HEX_RADIUS, HEX_GAP);
      setCamera((prev) => {
        const z = zoomOverride ?? prev.zoom;
        return {
          zoom: z,
          x: viewport.width / 2 - cx * z,
          y: viewport.height / 2 - cy * z,
        };
      });
    },
    [cat.x, cat.y, viewport.height, viewport.width],
  );

  const zoomAt = useCallback((factor: number, pivotX: number, pivotY: number) => {
    setCamera((prev) => {
      const nextZoom = Math.max(0.2, Math.min(2.5, prev.zoom * factor));
      const worldX = (pivotX - prev.x) / prev.zoom;
      const worldY = (pivotY - prev.y) / prev.zoom;
      return {
        zoom: nextZoom,
        x: pivotX - worldX * nextZoom,
        y: pivotY - worldY * nextZoom,
      };
    });
  }, []);

  const clientToCanvas = useCallback(
    (canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? viewport.width / rect.width : 1;
      const scaleY = rect.height > 0 ? viewport.height / rect.height : 1;
      return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY,
      };
    },
    [viewport.height, viewport.width],
  );

  // Measure responsive container.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(320, Math.min(540, Math.floor(w * 0.8)));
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

  // Non-passive wheel listener so scrolling zooms smoothly without scrolling the page.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.deltaY === 0) return;
      const pt = clientToCanvas(canvas, e.clientX, e.clientY);
      zoomAt(e.deltaY < 0 ? 1.12 : 0.89, pt.x, pt.y);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [clientToCanvas, zoomAt]);

  // Center on cat when board dimensions or seed change; preserve zoom on viewport resize.
  useEffect(() => {
    if (!viewport.measured) return;
    const boardKey = `${state.seed}:${rows}x${cols}`;
    if (framedBoardKeyRef.current !== boardKey) {
      framedBoardKeyRef.current = boardKey;
      prevViewportRef.current = { width: viewport.width, height: viewport.height };
      const { width: bw, height: bh } = hexBoardSize(rows, cols, HEX_RADIUS, HEX_GAP);
      const fitZoom = Math.min(viewport.width / bw, viewport.height / bh);
      const initialZoom = Math.max(0.45, Math.min(1.1, fitZoom * 1.4));
      const { cx, cy } = hexToPixel(catRef.current.x, catRef.current.y, HEX_RADIUS, HEX_GAP);
      setCamera({
        zoom: initialZoom,
        x: viewport.width / 2 - cx * initialZoom,
        y: viewport.height / 2 - cy * initialZoom,
      });
      return;
    }

    const prev = prevViewportRef.current;
    if (prev && (prev.width !== viewport.width || prev.height !== viewport.height)) {
      const dx = (viewport.width - prev.width) / 2;
      const dy = (viewport.height - prev.height) / 2;
      prevViewportRef.current = { width: viewport.width, height: viewport.height };
      setCamera((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
    }
  }, [state.seed, rows, cols, viewport.measured, viewport.width, viewport.height]);

  const fitBoard = useCallback(() => {
    const { width: bw, height: bh } = hexBoardSize(rows, cols, HEX_RADIUS, HEX_GAP);
    const fitZoom = Math.max(
      0.2,
      Math.min(1.2, Math.min(viewport.width / bw, viewport.height / bh) * 0.94),
    );
    setCamera({
      zoom: fitZoom,
      x: (viewport.width - bw * fitZoom) / 2,
      y: (viewport.height - bh * fitZoom) / 2,
    });
  }, [rows, cols, viewport.width, viewport.height]);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hoverKey = `${state.seed}:${rows}x${cols}:${status}`;
  const [prevHoverKey, setPrevHoverKey] = useState(hoverKey);
  if (hoverKey !== prevHoverKey) {
    setPrevHoverKey(hoverKey);
    if (hoveredIdx !== null) setHoveredIdx(null);
  }

  // Draw visible hexes inside requestAnimationFrame with LOD for zoomed-out 100x100 boards.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const frameId = window.requestAnimationFrame(() => {
      const targetW = Math.round(viewport.width * dpr);
      const targetH = Math.round(viewport.height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = isDark ? "#17171a" : "#f7f8fa";
      ctx.fillRect(0, 0, viewport.width, viewport.height);

      ctx.save();
      ctx.translate(camera.x, camera.y);
      ctx.scale(camera.zoom, camera.zoom);

      const showDetail = camera.zoom >= 0.45;
      const minWorldX = -camera.x / camera.zoom - HEX_RADIUS * 2;
      const maxWorldX = (viewport.width - camera.x) / camera.zoom + HEX_RADIUS * 2;
      const minWorldY = -camera.y / camera.zoom - HEX_RADIUS * 2;
      const maxWorldY = (viewport.height - camera.y) / camera.zoom + HEX_RADIUS * 2;

      const catIdx = toIndex(cat.x, cat.y, cols);
      const lastBlockedIdx = cursor > 0 ? history[cursor - 1].blockedCell : -1;
      const maxDist = getHeatmapMaxDist(rows, cols);

      for (let y = 0; y < rows; y++) {
        const cy = HEX_RADIUS + y * HEX_STEP_Y;
        if (cy < minWorldY || cy > maxWorldY) continue;
        const rowOffsetX = (y & 1) === 1 ? HEX_STEP_X * 0.5 : 0;

        for (let x = 0; x < cols; x++) {
          const cx = HEX_HALF_W + x * HEX_STEP_X + rowOffsetX;
          if (cx < minWorldX || cx > maxWorldX) continue;

          const idx = y * cols + x;
          const isCat = idx === catIdx;
          const isBlocked = blocked[idx] === 1;
          const isLastMove = idx === lastBlockedIdx;
          const isHint = idx === hintCellIdx;
          const isPath = showPaths && dagCells.has(idx);

          drawHexPath(ctx, cx, cy, HEX_RADIUS);
          const { fill, stroke } = resolveCellStyle({
            idx,
            isBlocked,
            isCat,
            isLastMove,
            isHint,
            isPath,
            showHeatmap,
            status,
            dist: field.dist[idx],
            maxDist,
            isDark,
          });
          const isHovered = status === "playing" && hoveredIdx === idx && !isBlocked && !isCat;
          ctx.fillStyle = fill;
          ctx.strokeStyle = isHovered ? (isDark ? "#f8fafc" : "#0f172a") : stroke;
          ctx.fill();
          if (showDetail || isCat || isLastMove || isHint || isHovered) {
            ctx.lineWidth = isCat || isLastMove || isHint || isHovered ? 2.2 : 1.1;
            ctx.stroke();
          }

          if (isBlocked && showDetail) {
            drawHexPath(ctx, cx, cy, HEX_RADIUS * 0.58);
            ctx.strokeStyle = "#64748b";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      // Draw Neko or paw print sprite on top of hexes so ears overlap naturally.
      const { cx: catCx, cy: catCy } = hexToPixel(cat.x, cat.y, HEX_RADIUS, HEX_GAP);
      if (!hideCat) {
        const revealed = catRevealId === catRevealKey && catRevealKey > 0;
        const catAlpha = revealed ? 1 - Math.pow(1 - catReveal.progress, 2) : 1;
        if (catAlpha > 0.01) {
          if (status === "lose") {
            const paw = pawRef.current;
            if (paw && paw.complete && paw.naturalWidth > 0) {
              const s = (HEX_RADIUS / 22) * 1.15;
              ctx.save();
              ctx.globalAlpha = catAlpha;
              ctx.drawImage(paw, catCx - 16 * s, catCy - 14 * s, 32 * s, 28 * s);
              ctx.restore();
            }
          } else {
            let facingLeft = true;
            for (let i = Math.min(cursor, history.length) - 1; i >= 0; i--) {
              const entry = history[i];
              if (entry?.catAfter) {
                const prevPx = hexToPixel(
                  entry.catBefore.x,
                  entry.catBefore.y,
                  HEX_RADIUS,
                  HEX_GAP,
                );
                const nextPx = hexToPixel(entry.catAfter.x, entry.catAfter.y, HEX_RADIUS, HEX_GAP);
                facingLeft = isLeftward(
                  hopDirFromDelta(nextPx.cx - prevPx.cx, nextPx.cy - prevPx.cy),
                );
                break;
              }
            }
            ctx.save();
            ctx.fillStyle = isDark ? "#020617" : "#0f172a";
            ctx.globalAlpha = 0.22 * catAlpha;
            ctx.beginPath();
            ctx.ellipse(
              catCx + 1.5 * CAT_SCALE,
              catCy + 8.5 * CAT_SCALE,
              11 * CAT_SCALE,
              3 * CAT_SCALE,
              0,
              0,
              Math.PI * 2,
            );
            ctx.fill();
            ctx.restore();
            ctx.save();
            ctx.globalAlpha = catAlpha;
            drawCatFrame(
              ctx,
              status === "win" ? CAT_TRAPPED : CAT_REST,
              catCx,
              catCy,
              CAT_SCALE,
              !facingLeft,
              isDark ? CAT_PALETTE_DARK : CAT_PALETTE_LIGHT,
              status === "win" ? "sad" : "open",
            );
            ctx.restore();
          }
        }
      }

      ctx.restore();
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [
    blocked,
    camera,
    cat,
    catReveal.progress,
    catRevealId,
    catRevealKey,
    cols,
    hideCat,
    cursor,
    dagCells,
    dpr,
    field.dist,
    hintCellIdx,
    history,
    hoveredIdx,
    isDark,
    rows,
    showHeatmap,
    showPaths,
    spriteReadyTick,
    status,
    viewport,
  ]);

  return (
    <div ref={containerRef} className="w-full">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <span>{t("game.chatNoir.board.canvasHint", { rows, cols })}</span>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[11px] text-ink-muted">
            {Math.round(camera.zoom * 100)}%
          </span>
          <Button
            variant="secondary"
            aria-label={t("game.chatNoir.board.zoomOut")}
            className="min-h-9 min-w-9 px-2.5 py-1 text-xs sm:min-h-0 sm:min-w-0"
            onClick={() => zoomAt(0.8, viewport.width / 2, viewport.height / 2)}
          >
            −
          </Button>
          <Button
            variant="secondary"
            aria-label={t("game.chatNoir.board.zoomIn")}
            className="min-h-9 min-w-9 px-2.5 py-1 text-xs sm:min-h-0 sm:min-w-0"
            onClick={() => zoomAt(1.25, viewport.width / 2, viewport.height / 2)}
          >
            +
          </Button>
          <Button
            variant="secondary"
            className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0"
            onClick={fitBoard}
          >
            {t("game.chatNoir.board.fit")}
          </Button>
          <Button
            variant="secondary"
            className="min-h-9 px-2.5 py-1 text-xs sm:min-h-0"
            onClick={() => centerOnCat()}
          >
            {t("game.chatNoir.board.centerCat")}
          </Button>
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-xl border border-line bg-canvas">
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t("game.chatNoir.board.canvasAriaLabel", {
            title: t("game.chatNoir.meta.title"),
            rows,
            cols,
          })}
          style={{ height: viewport.height }}
          className="block w-full cursor-grab touch-none active:cursor-grabbing"
          onPointerLeave={() => setHoveredIdx(null)}
          onPointerDown={(e) => {
            if (e.pointerType === "mouse" && e.button !== 0) return;
            setHoveredIdx(null);
            e.currentTarget.setPointerCapture(e.pointerId);
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

            if (pointersRef.current.size === 1) {
              gestureRef.current = {
                ...gestureRef.current,
                mode: "pan",
                startX: e.clientX,
                startY: e.clientY,
                camX: camera.x,
                camY: camera.y,
                moved: false,
              };
            } else if (pointersRef.current.size === 2) {
              const [p1, p2] = Array.from(pointersRef.current.values());
              const mid = clientToCanvas(e.currentTarget, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
              gestureRef.current = {
                ...gestureRef.current,
                mode: "pinch",
                moved: true,
                pinchDist: Math.hypot(p1.x - p2.x, p1.y - p2.y) || 1,
                pinchZoom: camera.zoom,
                pinchMidWorldX: (mid.x - camera.x) / camera.zoom,
                pinchMidWorldY: (mid.y - camera.y) / camera.zoom,
              };
            }
          }}
          onPointerMove={(e) => {
            if (!pointersRef.current.has(e.pointerId)) {
              if (e.pointerType === "mouse" && status === "playing") {
                const pt = clientToCanvas(e.currentTarget, e.clientX, e.clientY);
                const worldX = (pt.x - camera.x) / camera.zoom;
                const worldY = (pt.y - camera.y) / camera.zoom;
                const coord = pixelToHex(worldX, worldY, rows, cols, HEX_RADIUS, HEX_GAP);
                setHoveredIdx(coord ? toIndex(coord.x, coord.y, cols) : null);
              }
              return;
            }
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

            const g = gestureRef.current;
            if (g.mode === "pinch" && pointersRef.current.size >= 2) {
              const [p1, p2] = Array.from(pointersRef.current.values());
              const mid = clientToCanvas(e.currentTarget, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2);
              const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
              const nextZoom = Math.max(0.2, Math.min(2.5, g.pinchZoom * (dist / g.pinchDist)));
              setCamera({
                zoom: nextZoom,
                x: mid.x - g.pinchMidWorldX * nextZoom,
                y: mid.y - g.pinchMidWorldY * nextZoom,
              });
            } else if (g.mode === "pan" && pointersRef.current.size === 1) {
              const dx = e.clientX - g.startX;
              const dy = e.clientY - g.startY;
              if (!g.moved && Math.hypot(dx, dy) > 6) g.moved = true;
              if (g.moved) {
                setCamera((prev) => ({ ...prev, x: g.camX + dx, y: g.camY + dy }));
              }
            }
          }}
          onPointerUp={(e) => {
            const g = gestureRef.current;
            const wasTap = g.mode === "pan" && !g.moved && pointersRef.current.size === 1;
            pointersRef.current.delete(e.pointerId);

            if (pointersRef.current.size === 0) {
              g.mode = "idle";
            } else if (pointersRef.current.size === 1) {
              // Released one finger of a pinch -> never fire a tap.
              g.moved = true;
              g.mode = "idle";
            }

            if (!wasTap || status !== "playing") return;
            const pt = clientToCanvas(e.currentTarget, e.clientX, e.clientY);
            const worldX = (pt.x - camera.x) / camera.zoom;
            const worldY = (pt.y - camera.y) / camera.zoom;
            const coord = pixelToHex(worldX, worldY, rows, cols, HEX_RADIUS, HEX_GAP);
            if (coord) onCellClick(coord.x, coord.y);
          }}
          onPointerCancel={(e) => {
            pointersRef.current.delete(e.pointerId);
            if (pointersRef.current.size === 0) gestureRef.current.mode = "idle";
          }}
          onLostPointerCapture={(e) => {
            pointersRef.current.delete(e.pointerId);
            if (pointersRef.current.size === 0) gestureRef.current.mode = "idle";
          }}
        />
      </div>
    </div>
  );
}
