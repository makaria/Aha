import { createContext, useContext } from "react";
import { hexToPixel } from "../../engine";

export interface BoardPoint {
  x: number;
  y: number;
}

/** Converts a board cell coordinate (col, row) into client-space pixels. */
export type CellCenterResolver = (col: number, row: number) => BoardPoint | null;

/**
 * Shared handle between the active board renderer (SVG or Canvas) and consumers
 * that need cell screen positions (e.g. the generation wall animation), without
 * prop-drilling renderer-specific refs through the component tree.
 */
export interface BoardGeometry {
  setCellCenterResolver(resolver: CellCenterResolver | null): () => void;
  resolveCellCenter(col: number, row: number): BoardPoint | null;
}

export function createBoardGeometry(): BoardGeometry {
  let resolver: CellCenterResolver | null = null;
  return {
    setCellCenterResolver(next) {
      resolver = next;
      return () => {
        if (resolver === next) resolver = null;
      };
    },
    resolveCellCenter(col, row) {
      return resolver ? resolver(col, row) : null;
    },
  };
}

export const BoardGeometryContext = createContext<BoardGeometry | null>(null);

export function useBoardGeometry(): BoardGeometry | null {
  return useContext(BoardGeometryContext);
}

/** Builds a client-space cell-center resolver for the SVG renderer. */
export function createSvgCellCenterResolver(params: {
  getSvg: () => SVGSVGElement | null;
  radius: number;
  gap: number;
}): CellCenterResolver {
  const { getSvg, radius, gap } = params;
  return (col, row) => {
    const svg = getSvg();
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const { cx, cy } = hexToPixel(col, row, radius, gap);
    const pt = svg.createSVGPoint();
    pt.x = cx;
    pt.y = cy;
    const screen = pt.matrixTransform(ctm);
    return { x: screen.x, y: screen.y };
  };
}

/** Builds a client-space cell-center resolver for the pannable Canvas renderer. */
export function createCanvasCellCenterResolver(params: {
  getCanvas: () => HTMLCanvasElement | null;
  camera: { x: number; y: number; zoom: number };
  viewport: { width: number; height: number };
  hexRadius: number;
  hexGap: number;
}): CellCenterResolver {
  const { getCanvas, camera, viewport, hexRadius, hexGap } = params;
  return (col, row) => {
    const canvas = getCanvas();
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { cx, cy } = hexToPixel(col, row, hexRadius, hexGap);
    return {
      x: rect.left + (camera.x + cx * camera.zoom) * (rect.width / viewport.width),
      y: rect.top + (camera.y + cy * camera.zoom) * (rect.height / viewport.height),
    };
  };
}
