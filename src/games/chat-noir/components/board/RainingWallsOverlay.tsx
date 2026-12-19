import { useEffect, useRef } from "react";
import { useDevicePixelRatio } from "@/hooks/useDevicePixelRatio";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useT } from "@/i18n/react";
import { cn } from "@/lib";
import type { GenerationProgress } from "../../engine";
import { useBoardGeometry } from "./boardGeometry";

export interface RainingWallsOverlayProps {
  /** Whether the worker is actively generating a board. */
  isGenerating: boolean;
  /** Live progress reported by `board/worker.ts` (if available). */
  progress: GenerationProgress | null;
  /** Incremented whenever the user triggers a new game / size / difficulty change. */
  generationKey: number;
  rows: number;
  cols: number;
  /** Final initial walls of the newly generated board (`1 = wall`). */
  initialBlocked: Uint8Array;
  isDark: boolean;
  /** User setting: when false, skip the raining/landing animation (board still locked). */
  enabled: boolean;
  /** Generation key whose settle animation has completed (owned by the board stage). */
  settledKey: number;
  /** Called when the settle animation for `generationKey` finishes (or is skipped). */
  onSettled: (key: number) => void;
}

interface RainDrop {
  col: number;
  y: number; // normalized [0..1]
  speed: number; // normalized units per second
  length: number; // trail length in hex units
  seed: number;
}

interface LandingWall {
  col: number;
  row: number;
  delay: number; // seconds
  duration: number; // seconds
}

function drawMiniHex(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + r * Math.cos(angle);
    const py = cy + r * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

const SETTLE_INTRO_MS = 140;
const SETTLE_HOLD_MS = 140;
const FALLBACK_SETTLE_MS = 1120;

/**
 * Matrix-inspired "raining walls" generation animation.
 * - While `isGenerating` is true: cascades wall hex tiles down every column with a live status pill.
 * - Once the board is ready (or immediately for sync tiers): stops spawning rain and lands the
 *   exact fixed `initialBlocked` walls into their final hex positions, then fades out cleanly.
 */
export function RainingWallsOverlay({
  isGenerating,
  progress,
  generationKey,
  rows,
  cols,
  initialBlocked,
  isDark,
  enabled,
  settledKey,
  onSettled,
}: RainingWallsOverlayProps) {
  const t = useT();
  const boardGeometry = useBoardGeometry();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dpr = useDevicePixelRatio();
  const prefersReducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const animate = enabled && !prefersReducedMotion;

  // Mark generations as settled when the animation is skipped so re-enabling the
  // setting later does not replay an old animation.
  useEffect(() => {
    if (!animate && generationKey > 0 && settledKey !== generationKey) {
      onSettled(generationKey);
    }
  }, [animate, generationKey, settledKey, onSettled]);

  // Remember the key that started settling when generation finished.
  const isSettling = animate && !isGenerating && generationKey > 0 && settledKey !== generationKey;
  const visible = isGenerating || isSettling;

  // Keep latest values in refs so the rAF loop never restarts unnecessarily.
  const isGeneratingRef = useRef(isGenerating);
  isGeneratingRef.current = isGenerating;
  const initialBlockedRef = useRef(initialBlocked);
  initialBlockedRef.current = initialBlocked;

  useEffect(() => {
    if (!visible || !animate) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const clampedCols = Math.min(cols, 24);
    const drops: RainDrop[] = Array.from({ length: clampedCols }, (_, c) => ({
      col: c,
      y: -Math.random() * 1.15,
      speed: 0.72 + Math.random() * 0.85,
      length: 3 + Math.floor(Math.random() * 4),
      seed: Math.random() * 1000,
    }));

    let settleStartMs: number | null = isGeneratingRef.current ? null : performance.now();
    let landingWalls: LandingWall[] | null = null;
    let settleDurationMs = FALLBACK_SETTLE_MS;
    let lastTime = performance.now();
    let rafId = 0;

    const buildLandingWalls = (): LandingWall[] => {
      const blk = initialBlockedRef.current;
      const list: LandingWall[] = [];
      const rowStep = rows > 0 ? 1 / rows : 0.1;
      let maxEndSec = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const idx = r * cols + c;
          if (blk[idx] !== 1) continue;
          // Same pace as the rain phase (~0.72–1.57 heights/sec), slightly tighter band,
          // so final walls fall at the same speed as normal raindrops.
          const dropDist = 0.5 + (c % 3) * 0.14 + rowStep;
          const dropSpeed = 1.0 + ((c * 3 + r * 5) % 4) * 0.1;
          const delay =
            SETTLE_INTRO_MS / 1000 + (c / Math.max(1, cols)) * 0.2 + (r / Math.max(1, rows)) * 0.1;
          const duration = dropDist / dropSpeed;
          maxEndSec = Math.max(maxEndSec, delay + duration);
          list.push({ col: c, row: r, delay, duration });
        }
      }
      settleDurationMs = Math.max(400, (maxEndSec + SETTLE_HOLD_MS / 1000) * 1000);
      return list;
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      if (!isGeneratingRef.current && settleStartMs === null) {
        settleStartMs = now;
      }

      if (!isGeneratingRef.current && settleStartMs !== null && !landingWalls) {
        landingWalls = buildLandingWalls();
      }

      const settleElapsedMs = settleStartMs === null ? 0 : now - settleStartMs;
      const settleT = Math.min(1, settleElapsedMs / settleDurationMs);

      // Gentle frosted tint while actively generating; fades out during landing.
      const backdropAlpha = isGeneratingRef.current ? 0.34 : 0.28 * (1 - settleT);
      if (backdropAlpha > 0.01) {
        ctx.fillStyle = isDark
          ? `rgba(15, 23, 42, ${backdropAlpha.toFixed(3)})`
          : `rgba(248, 250, 252, ${backdropAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }

      const hexRadius = Math.max(
        4,
        Math.min(width / (Math.max(1, cols) * 2.05), height / (Math.max(1, rows) * 1.95)),
      );
      const stepYNorm = (hexRadius * 1.85) / Math.max(1, height);

      // Phase 1: Matrix raining wall tiles
      const rainFade = isGeneratingRef.current ? 1 : Math.max(0, 1 - settleT * 1.4);
      if (rainFade > 0.01) {
        for (let i = 0; i < drops.length; i++) {
          const drop = drops[i];
          drop.y += drop.speed * dt;
          if (isGeneratingRef.current && drop.y - drop.length * stepYNorm > 1.08) {
            drop.y = -0.05 - Math.random() * 0.45;
            drop.speed = 0.72 + Math.random() * 0.85;
          }

          const x = ((drop.col + 0.5) / clampedCols) * width;
          for (let k = 0; k < drop.length; k++) {
            const tileYNorm = drop.y - k * stepYNorm;
            if (tileYNorm < -0.08 || tileYNorm > 1.08) continue;
            const y = tileYNorm * height;
            const isLead = k === 0;
            const tailRatio = 1 - k / drop.length;
            const alpha = (isLead ? 0.92 : 0.48 * tailRatio) * rainFade;

            drawMiniHex(ctx, x, y, hexRadius * (isLead ? 0.94 : 0.86));
            if (isDark) {
              // Match the dark-mode blocked wall (#0f172a) so the lead tile reads as a
              // black wall, while trail tiles fade out quickly instead of looking like
              // a solid stack of walls.
              const fillAlpha = (isLead ? 0.95 : 0.3 * tailRatio) * rainFade;
              ctx.fillStyle = `rgba(15, 23, 42, ${fillAlpha.toFixed(3)})`;
              ctx.strokeStyle = `rgba(71, 85, 105, ${(fillAlpha * 0.95).toFixed(3)})`;
            } else if (isLead) {
              ctx.fillStyle = `rgba(71, 85, 105, ${alpha.toFixed(3)})`;
              ctx.strokeStyle = `rgba(15, 23, 42, ${(alpha * 0.85).toFixed(3)})`;
            } else {
              ctx.fillStyle = `rgba(100, 116, 139, ${alpha.toFixed(3)})`;
              ctx.strokeStyle = `rgba(71, 85, 105, ${(alpha * 0.65).toFixed(3)})`;
            }
            ctx.fill();
            ctx.lineWidth = isLead ? 1.4 : 0.9;
            ctx.stroke();
          }
        }
      }

      // Phase 2: Actual fixed initial walls fall into place and lock with a subtle flash ring
      if (!isGeneratingRef.current && settleStartMs !== null && landingWalls) {
        const elapsedSec = settleElapsedMs / 1000;
        const resolveCenter = (col: number, row: number) => {
          const client = boardGeometry ? boardGeometry.resolveCellCenter(col, row) : null;
          if (!client) return null;
          return { x: client.x - rect.left, y: client.y - rect.top };
        };

        // Match the landing wall hex size to the real rendered board cells.
        let landingHexRadius = hexRadius * 0.92;
        const anchor = resolveCenter(0, 0);
        if (anchor) {
          const right = cols > 1 ? resolveCenter(1, 0) : null;
          const down = rows > 1 ? resolveCenter(0, 1) : null;
          if (right) {
            const stepX = Math.hypot(right.x - anchor.x, right.y - anchor.y);
            if (stepX > 1) landingHexRadius = Math.max(3, (stepX / Math.sqrt(3)) * 0.94);
          } else if (down) {
            const stepY = Math.hypot(down.x - anchor.x, down.y - anchor.y);
            if (stepY > 1) landingHexRadius = Math.max(3, (stepY / 1.5) * 0.94);
          }
        }
        const rowStepPx = rows > 0 ? height / rows : 40;

        for (let i = 0; i < landingWalls.length; i++) {
          const w = landingWalls[i];
          const local = (elapsedSec - w.delay) / w.duration;
          if (local < 0) continue;

          const p = Math.min(1, local);
          // Constant fall speed (like the rain drops); the lock glint provides the "hit".
          const resolved = resolveCenter(w.col, w.row);
          const xOffset = (w.row & 1) * 0.5;
          const x = resolved ? resolved.x : ((w.col + 0.5 + xOffset) / (cols + 0.5)) * width;
          const targetY = resolved ? resolved.y : ((w.row + 0.5) / rows) * height;
          const startY = Math.max(
            -0.3 * height,
            targetY - (0.5 + (w.col % 3) * 0.14) * height - rowStepPx,
          );
          const y = startY + (targetY - startY) * p;
          const scale = p < 1 ? 0.92 + 0.08 * p : 1;
          const alpha = p < 1 ? 0.88 + 0.12 * p : 1;
          const lockAge = elapsedSec - (w.delay + w.duration);
          const r = landingHexRadius * scale;

          // Final wall look mirrors the board's blocked-cell style so the hand-off
          // from overlay walls to the real board walls is seamless.
          drawMiniHex(ctx, x, y, r);
          ctx.fillStyle = isDark
            ? `rgba(15, 23, 42, ${alpha.toFixed(3)})`
            : `rgba(51, 65, 85, ${alpha.toFixed(3)})`;
          ctx.fill();
          ctx.lineWidth = 1.4;
          if (p < 1) {
            ctx.strokeStyle = isDark
              ? `rgba(71, 85, 105, ${(alpha * 0.6).toFixed(3)})`
              : `rgba(234, 88, 12, ${(alpha * 0.4).toFixed(3)})`;
          } else if (lockAge < 0.09) {
            const f = Math.max(0, 1 - lockAge / 0.09);
            ctx.strokeStyle = isDark
              ? `rgba(${Math.round(71 + 77 * f)}, ${Math.round(85 + 78 * f)}, ${Math.round(105 + 79 * f)}, ${alpha.toFixed(3)})`
              : `rgba(${Math.round(30 + 204 * f)}, ${Math.round(41 + 47 * f)}, ${Math.round(59 - 47 * f)}, ${alpha.toFixed(3)})`;
          } else {
            ctx.strokeStyle = isDark
              ? `rgba(71, 85, 105, ${alpha.toFixed(3)})`
              : `rgba(30, 41, 59, ${alpha.toFixed(3)})`;
          }
          ctx.stroke();

          drawMiniHex(ctx, x, y, r * 0.62);
          ctx.strokeStyle = `rgba(100, 116, 139, ${(alpha * 0.75).toFixed(3)})`;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
      }

      if (settleStartMs !== null && settleElapsedMs >= settleDurationMs) {
        onSettled(generationKey);
        return;
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [visible, animate, generationKey, rows, cols, isDark, dpr, onSettled, boardGeometry]);

  if (!visible) return null;

  const percent = progress?.percent ?? 0;

  return (
    <div
      className={cn(
        "absolute inset-0 z-20 flex items-center justify-center overflow-hidden rounded-2xl",
        isGenerating ? "pointer-events-auto cursor-wait" : "pointer-events-none",
      )}
      aria-hidden={!isGenerating}
    >
      {animate && <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />}

      {isGenerating && !animate && (
        <div
          className={cn(
            "pointer-events-none absolute inset-0",
            isDark ? "bg-slate-900/35" : "bg-slate-100/60",
          )}
          aria-hidden="true"
        />
      )}

      {isGenerating && (
        <div
          className={cn(
            "absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-sm backdrop-blur-md",
            isDark
              ? "border-slate-600/80 bg-slate-900/85 text-slate-100"
              : "border-slate-300/80 bg-white/90 text-slate-800",
          )}
          role="status"
          aria-live="polite"
        >
          <span
            className={cn(
              "inline-block h-2 w-2 rounded-full bg-orange-500",
              animate && "animate-pulse",
            )}
          />
          <span>
            {percent > 0 && percent < 100
              ? t("game.chatNoir.generating.progress", { percent })
              : t("game.chatNoir.generating.label")}
          </span>
        </div>
      )}
    </div>
  );
}
