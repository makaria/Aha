import type { GameMeta } from "../../config/games.types";

export const gameConfig: GameMeta = {
  order: 2,
  to: "/Mine-Sweeper",
  slug: "mine-sweeper",
  title: "Mine Sweeper",
  shortTitle: "Mine Sweeper",
  description:
    "Minesweeper with a guaranteed safe first click, chording, and a built-in logic solver.",
  tag: "Grid · Logic",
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
