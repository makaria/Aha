import type { PresetId, PresetSpec } from "./types";

export const MIN_DIM = 5;
export const MAX_DIM = 50;
export const CANVAS_CELL_THRESHOLD = 600;

export const PRESETS: Record<Exclude<PresetId, "custom">, PresetSpec> = {
  beginner: {
    id: "beginner",
    labelKey: "game.mineSweeper.preset.beginner",
    shortLabelKey: "game.mineSweeper.preset.beginnerShort",
    rows: 9,
    cols: 9,
    mines: 10,
  },
  intermediate: {
    id: "intermediate",
    labelKey: "game.mineSweeper.preset.intermediate",
    shortLabelKey: "game.mineSweeper.preset.intermediateShort",
    rows: 16,
    cols: 16,
    mines: 40,
  },
  expert: {
    id: "expert",
    labelKey: "game.mineSweeper.preset.expert",
    shortLabelKey: "game.mineSweeper.preset.expertShort",
    rows: 16,
    cols: 30,
    mines: 99,
  },
};

export const PRESET_LIST: readonly PresetSpec[] = [
  PRESETS.beginner,
  PRESETS.intermediate,
  PRESETS.expert,
];

/**
 * Maximum mines that still allow a safe 3x3 opening zone around any first click.
 */
export function maxMinesForBoard(rows: number, cols: number): number {
  const total = rows * cols;
  return Math.max(1, Math.min(total - 9, Math.floor(total * 0.35)));
}
