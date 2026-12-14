import type { CampaignLevel } from "./types";

function parsePattern(rows: string[]): number[] {
  const board: number[] = [];
  for (const row of rows) {
    for (const ch of row) {
      board.push(ch === "#" ? 1 : 0);
    }
  }
  return board;
}

export const CAMPAIGN_LEVELS: readonly CampaignLevel[] = [
  {
    id: "spark-3x3",
    name: "I. Ember Spark",
    subtitle: "3×3 Classic · Learn the Cross",
    config: { rows: 3, cols: 3, topology: "cross", wrap: false },
    board: parsePattern([".#.", "###", ".#."]),
  },
  {
    id: "corners-3x3",
    name: "II. Four Winds",
    subtitle: "3×3 Classic · Corner Parity",
    config: { rows: 3, cols: 3, topology: "cross", wrap: false },
    board: parsePattern(["#.#", "...", "#.#"]),
  },
  {
    id: "totem-ring-4x4",
    name: "III. Maelstrom Ring",
    subtitle: "4×4 Classic · Nullspace Echo",
    config: { rows: 4, cols: 4, topology: "cross", wrap: false },
    board: parsePattern([".##.", "#..#", "#..#", ".##."]),
  },
  {
    id: "molten-cross-5x5",
    name: "IV. Molten Core",
    subtitle: "5×5 Classic · Iconic Cross",
    config: { rows: 5, cols: 5, topology: "cross", wrap: false },
    board: parsePattern(["..#..", "..#..", "#####", "..#..", "..#.."]),
  },
  {
    id: "ragnaros-crown-5x5",
    name: "V. Firelord's Crown",
    subtitle: "5×5 Classic · Full Blaze",
    config: { rows: 5, cols: 5, topology: "cross", wrap: false },
    board: parsePattern(["#####", "#####", "#####", "#####", "#####"]),
  },
  {
    id: "diagonal-storm-5x5",
    name: "VI. Stormstrike",
    subtitle: "5×5 Diagonal (×) · Lightning Totems",
    config: { rows: 5, cols: 5, topology: "diagonal", wrap: false },
    board: parsePattern(["#...#", ".#.#.", "..#..", ".#.#.", "#...#"]),
  },
  {
    id: "burst-totem-5x5",
    name: "VII. Earthquake",
    subtitle: "5×5 Burst (3×3) · Tremor",
    config: { rows: 5, cols: 5, topology: "burst", wrap: false },
    board: parsePattern([".....", ".###.", ".#.#.", ".###.", "....."]),
  },
  {
    id: "toroidal-throne-5x5",
    name: "VIII. Throne of Tides",
    subtitle: "5×5 Wrap-Around · Endless Maelstrom",
    config: { rows: 5, cols: 5, topology: "cross", wrap: true },
    board: parsePattern(["#...#", ".....", "..#..", ".....", "#...#"]),
  },
  {
    id: "elemental-6x6",
    name: "IX. Draenor Spire",
    subtitle: "6×6 Classic · Unique Solution",
    config: { rows: 6, cols: 6, topology: "cross", wrap: false },
    board: parsePattern(["######", "#....#", "#.##.#", "#.##.#", "#....#", "######"]),
  },
];

export function findCampaignLevel(id: string): CampaignLevel | undefined {
  return CAMPAIGN_LEVELS.find((level) => level.id === id);
}
