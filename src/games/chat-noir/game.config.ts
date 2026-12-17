import type { GameMeta } from "../../config/games.types";

export const gameConfig: GameMeta = {
  order: 1,
  to: "/Chat-Noir",
  slug: "chat-noir",
  title: "Chat Noir",
  shortTitle: "Chat Noir",
  description: "Trap the black cat on a hexagonal board before it reaches the edge.",
  tag: "Hex Grid · Trap the Cat",
  themeColor: "#bef264",
  manifestPath: "manifests/chat-noir.webmanifest",
  iconPath: "icons/chat-noir.svg",
  appleIconPath: "icons/chat-noir-192.png",
  png192Path: "icons/chat-noir-192.png",
  png512Path: "icons/chat-noir-512.png",
  offlineHtmlPath: "offline/chat-noir.html",
  offlineFilename: "chat-noir.html",
  offlineEntry: "/src/games/chat-noir/offline-main.tsx",
};
