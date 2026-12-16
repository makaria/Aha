export type GridNavKey =
  | "ArrowUp"
  | "ArrowDown"
  | "ArrowLeft"
  | "ArrowRight"
  | "Home"
  | "End"
  | "PageUp"
  | "PageDown";

export const GRID_NAV_KEYS: readonly string[] = [
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Home",
  "End",
  "PageUp",
  "PageDown",
];

export interface GridNavOptions {
  /** Wrap around at board edges (arithmetic row/column wrap, matching wrap-topology boards). */
  wrap?: boolean;
  /** Rows jumped by PageUp/PageDown (default min(5, rows - 1)). */
  pageRows?: number;
  /** When true, Home/End jump to the first/last cell of the whole grid instead of the row. */
  ctrlKey?: boolean;
}

/**
 * Pure roving-grid navigation helper shared by all DOM/SVG boards.
 * Returns the target cell index, or null when the key is not a grid navigation key.
 */
export function getGridNavTarget(
  key: string,
  index: number,
  rows: number,
  cols: number,
  options: GridNavOptions = {},
): number | null {
  if (rows <= 0 || cols <= 0) return null;
  const total = rows * cols;
  const safeIndex = Math.max(0, Math.min(index, total - 1));
  const r = Math.floor(safeIndex / cols);
  const c = safeIndex % cols;
  const wrap = options.wrap ?? false;

  switch (key) {
    case "ArrowRight": {
      const nextC = wrap ? (c + 1) % cols : Math.min(cols - 1, c + 1);
      return r * cols + nextC;
    }
    case "ArrowLeft": {
      const nextC = wrap ? (c - 1 + cols) % cols : Math.max(0, c - 1);
      return r * cols + nextC;
    }
    case "ArrowDown": {
      const nextR = wrap ? (r + 1) % rows : Math.min(rows - 1, r + 1);
      return nextR * cols + c;
    }
    case "ArrowUp": {
      const nextR = wrap ? (r - 1 + rows) % rows : Math.max(0, r - 1);
      return nextR * cols + c;
    }
    case "Home":
      return options.ctrlKey ? 0 : r * cols;
    case "End":
      return options.ctrlKey ? total - 1 : r * cols + (cols - 1);
    case "PageUp":
    case "PageDown": {
      const pageRows = options.pageRows ?? Math.max(1, Math.min(5, rows - 1));
      const delta = key === "PageUp" ? -pageRows : pageRows;
      const nextR = Math.max(0, Math.min(rows - 1, r + delta));
      return nextR * cols + c;
    }
    default:
      return null;
  }
}
