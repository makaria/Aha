import type { GameMeta } from "../../config/games.types";

export const gameConfig: GameMeta = {
  order: 3,
  to: "/Lava-Fountain",
  slug: "lava-fountain",
  title: "Lava Fountain",
  shortTitle: "Lava Fountain",
  description:
    "Douse the burning totems by flipping them and their neighbors — a Lights Out puzzle.",
  tag: "Lights Out · Logic",
  themeColor: "#ffedd5",
  manifestPath: "manifests/lava-fountain.webmanifest",
  iconPath: "icons/lava-fountain.svg",
  appleIconPath: "icons/lava-fountain-192.png",
  png192Path: "icons/lava-fountain-192.png",
  png512Path: "icons/lava-fountain-512.png",
  offlineHtmlPath: "offline/lava-fountain.html",
  offlineFilename: "lava-fountain.html",
  offlineEntry: "/src/games/lava-fountain/offline-main.tsx",
};
