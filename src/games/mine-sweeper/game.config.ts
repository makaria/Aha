import type { GameMeta } from "../../config/games.types";

export const gameConfig: GameMeta = {
  order: 2,
  to: "/Mine-Sweeper",
  slug: "mine-sweeper",
  title: "Mine Sweeper",
  shortTitle: "Mine Sweeper",
  description: "Classic minesweeper with safe first-click opening and logical chording.",
  tag: "Grid · Deduction",
  themeColor: "#d8dce1",
  manifestPath: "manifests/mine-sweeper.webmanifest",
  iconPath: "icons/mine-sweeper.svg",
  appleIconPath: "icons/mine-sweeper-192.png",
  png192Path: "icons/mine-sweeper-192.png",
  png512Path: "icons/mine-sweeper-512.png",
  offlineHtmlPath: "offline/mine-sweeper.html",
  offlineFilename: "mine-sweeper.html",
  offlineEntry: "/src/games/mine-sweeper/offline-main.tsx",
};
