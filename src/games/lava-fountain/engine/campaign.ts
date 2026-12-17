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
    nameKey: "game.lavaFountain.campaign.spark-3x3.name",
    subtitleKey: "game.lavaFountain.campaign.spark-3x3.subtitle",
    config: { rows: 3, cols: 3, topology: "cross", wrap: false },
    board: parsePattern([".#.", "###", ".#."]),
  },
  {
    id: "corners-3x3",
    nameKey: "game.lavaFountain.campaign.corners-3x3.name",
    subtitleKey: "game.lavaFountain.campaign.corners-3x3.subtitle",
    config: { rows: 3, cols: 3, topology: "cross", wrap: false },
    board: parsePattern(["#.#", "...", "#.#"]),
  },
  {
    id: "totem-ring-4x4",
    nameKey: "game.lavaFountain.campaign.totem-ring-4x4.name",
    subtitleKey: "game.lavaFountain.campaign.totem-ring-4x4.subtitle",
    config: { rows: 4, cols: 4, topology: "cross", wrap: false },
    board: parsePattern([".##.", "#..#", "#..#", ".##."]),
  },
  {
    id: "molten-cross-5x5",
    nameKey: "game.lavaFountain.campaign.molten-cross-5x5.name",
    subtitleKey: "game.lavaFountain.campaign.molten-cross-5x5.subtitle",
    config: { rows: 5, cols: 5, topology: "cross", wrap: false },
    board: parsePattern(["..#..", "..#..", "#####", "..#..", "..#.."]),
  },
  {
    id: "ragnaros-crown-5x5",
    nameKey: "game.lavaFountain.campaign.ragnaros-crown-5x5.name",
    subtitleKey: "game.lavaFountain.campaign.ragnaros-crown-5x5.subtitle",
    config: { rows: 5, cols: 5, topology: "cross", wrap: false },
    board: parsePattern(["#####", "#####", "#####", "#####", "#####"]),
  },
  {
    id: "diagonal-storm-5x5",
    nameKey: "game.lavaFountain.campaign.diagonal-storm-5x5.name",
    subtitleKey: "game.lavaFountain.campaign.diagonal-storm-5x5.subtitle",
    config: { rows: 5, cols: 5, topology: "diagonal", wrap: false },
    board: parsePattern(["#...#", ".#.#.", "..#..", ".#.#.", "#...#"]),
  },
  {
    id: "burst-totem-5x5",
    nameKey: "game.lavaFountain.campaign.burst-totem-5x5.name",
    subtitleKey: "game.lavaFountain.campaign.burst-totem-5x5.subtitle",
    config: { rows: 5, cols: 5, topology: "burst", wrap: false },
    board: parsePattern([".....", ".###.", ".#.#.", ".###.", "....."]),
  },
  {
    id: "toroidal-throne-5x5",
    nameKey: "game.lavaFountain.campaign.toroidal-throne-5x5.name",
    subtitleKey: "game.lavaFountain.campaign.toroidal-throne-5x5.subtitle",
    config: { rows: 5, cols: 5, topology: "cross", wrap: true },
    board: parsePattern(["#...#", ".....", "..#..", ".....", "#...#"]),
  },
  {
    id: "elemental-6x6",
    nameKey: "game.lavaFountain.campaign.elemental-6x6.name",
    subtitleKey: "game.lavaFountain.campaign.elemental-6x6.subtitle",
    config: { rows: 6, cols: 6, topology: "cross", wrap: false },
    board: parsePattern(["######", "#....#", "#.##.#", "#.##.#", "#....#", "######"]),
  },
];

export function findCampaignLevel(id: string): CampaignLevel | undefined {
  return CAMPAIGN_LEVELS.find((level) => level.id === id);
}
