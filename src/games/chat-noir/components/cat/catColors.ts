import type { GameStatus } from "../../engine";

export interface CatTileStyle {
  fill: string;
  stroke: string;
}

/** Cat-cell highlight palette for the board renderers. */
export const CAT_TILE_COLORS: Record<GameStatus, CatTileStyle> = {
  playing: { fill: "#fef08a", stroke: "#ca8a04" },
  win: { fill: "#bbf7d0", stroke: "#16a34a" },
  lose: { fill: "#fef3c7", stroke: "#f59e0b" },
};

export const CAT_TILE_COLORS_DARK: Record<GameStatus, CatTileStyle> = {
  playing: { fill: "#eab308", stroke: "#fde047" },
  win: { fill: "#166534", stroke: "#4ade80" },
  lose: { fill: "#92400e", stroke: "#fbbf24" },
};
