import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { GameConfigModule, GameMeta } from "./games.types.ts";

export { buildGameManifest, buildRootManifest } from "./manifest.ts";

export async function discoverGamesInNode(): Promise<readonly GameMeta[]> {
  const gamesDir = fileURLToPath(new URL("../games", import.meta.url));
  const discovered: GameMeta[] = [];

  if (fs.existsSync(gamesDir)) {
    for (const entry of fs.readdirSync(gamesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const configPath = path.join(gamesDir, entry.name, "game.config.ts");
      if (!fs.existsSync(configPath)) continue;
      const mod = (await import(pathToFileURL(configPath).href)) as Partial<GameConfigModule>;
      if (mod.gameConfig) {
        discovered.push(mod.gameConfig);
      }
    }
  }

  return discovered.sort(
    (a, b) => (a.order ?? 50) - (b.order ?? 50) || a.title.localeCompare(b.title),
  );
}
