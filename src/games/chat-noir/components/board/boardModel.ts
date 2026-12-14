import { DESKTOP_CANVAS_CELL_THRESHOLD, type GameStatus, type WhatIfPreview } from "../../engine";

export const MOBILE_CANVAS_DIM_THRESHOLD = 13;

export interface CellStyle {
  fill: string;
  stroke: string;
}

export const CAT_TILE_COLORS: Record<GameStatus, CellStyle> = {
  playing: { fill: "#fef08a", stroke: "#ca8a04" },
  win: { fill: "#bbf7d0", stroke: "#16a34a" },
  lose: { fill: "#fef3c7", stroke: "#f59e0b" },
};

export const CAT_TILE_COLORS_DARK: Record<GameStatus, CellStyle> = {
  playing: { fill: "#eab308", stroke: "#fde047" },
  win: { fill: "#166534", stroke: "#4ade80" },
  lose: { fill: "#92400e", stroke: "#fbbf24" },
};

/**
 * Single policy deciding when a board switches from interactive DOM SVG to frustum-culled Canvas.
 */
export function shouldUseCanvas(rows: number, cols: number, isMobile: boolean): boolean {
  if (isMobile) {
    return cols > MOBILE_CANVAS_DIM_THRESHOLD || rows > MOBILE_CANVAS_DIM_THRESHOLD;
  }
  return rows * cols > DESKTOP_CANVAS_CELL_THRESHOLD;
}

export function getHeatmapMaxDist(rows: number, cols: number): number {
  return Math.max(3, Math.floor(Math.min(rows, cols) / 2));
}

export function heatmapFill(dist: number, maxDist: number, isDark = false): string {
  if (!Number.isFinite(dist)) return isDark ? "#1e293b" : "#e2e8f0";
  const ratio = Math.min(1, dist / Math.max(1, maxDist));
  const hue = Math.round(12 + ratio * 130);
  return isDark ? `hsl(${hue} 58% 34%)` : `hsl(${hue} 78% 76%)`;
}

export interface CellStyleParams {
  idx: number;
  isBlocked: boolean;
  isCat: boolean;
  isLastMove: boolean;
  isPath: boolean;
  showHeatmap: boolean;
  status: GameStatus;
  dist: number;
  maxDist: number;
  isDark?: boolean;
  isHint?: boolean;
  isTouchTarget?: boolean;
  whatIfPreview?: WhatIfPreview | null;
}

/**
 * Resolves tile fill and stroke colors in strict priority order for both SVG and Canvas renderers.
 */
export function resolveCellStyle(params: CellStyleParams): CellStyle {
  const { idx, whatIfPreview, isDark = false } = params;

  if (params.isBlocked) {
    if (isDark) {
      return {
        fill: "#0f172a",
        stroke: params.isLastMove ? "#fbbf24" : "#475569",
      };
    }
    return {
      fill: "#334155",
      stroke: params.isLastMove ? "#f59e0b" : "#1e293b",
    };
  }
  if (params.isCat) {
    return isDark ? CAT_TILE_COLORS_DARK[params.status] : CAT_TILE_COLORS[params.status];
  }
  if (whatIfPreview && idx === whatIfPreview.hoverIdx) {
    if (whatIfPreview.trapsCat) {
      return isDark
        ? { fill: "#059669", stroke: "#34d399" }
        : { fill: "#34d399", stroke: "#059669" };
    }
    return isDark ? { fill: "#475569", stroke: "#94a3b8" } : { fill: "#64748b", stroke: "#334155" };
  }
  if (whatIfPreview && idx === whatIfPreview.nextCatIdx) {
    if (whatIfPreview.catEscapes) {
      return isDark
        ? { fill: "#7f1d1d", stroke: "#f87171" }
        : { fill: "#fca5a5", stroke: "#dc2626" };
    }
    return isDark ? { fill: "#78350f", stroke: "#fb923c" } : { fill: "#fde68a", stroke: "#ea580c" };
  }
  if (params.isHint) {
    return isDark ? { fill: "#3b0764", stroke: "#c084fc" } : { fill: "#ede9fe", stroke: "#7c3aed" };
  }
  if (params.isTouchTarget) {
    return isDark ? { fill: "#78350f", stroke: "#fbbf24" } : { fill: "#fde68a", stroke: "#d97706" };
  }
  if (whatIfPreview && whatIfPreview.dagCells.has(idx)) {
    return isDark ? { fill: "#431407", stroke: "#fb923c" } : { fill: "#ffedd5", stroke: "#f97316" };
  }
  if (params.isPath) {
    return isDark ? { fill: "#1e3a5f", stroke: "#38bdf8" } : { fill: "#ffffff", stroke: "#0284c7" };
  }
  if (params.showHeatmap) {
    return {
      fill: heatmapFill(params.dist, params.maxDist, isDark),
      stroke: isDark ? "#475569" : "#94a3b8",
    };
  }
  return isDark ? { fill: "#3f6212", stroke: "#65a30d" } : { fill: "#bef264", stroke: "#84cc16" };
}
