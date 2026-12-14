import { execFileSync } from "node:child_process";
import path from "node:path";
import { discoverGamesInNode } from "../src/config/games.node.ts";

const vpBin = path.resolve("node_modules/.bin/vp");
const games = await discoverGamesInNode();
const offlineGames = games.filter((game) => Boolean(game.offlineEntry));

for (const game of offlineGames) {
  console.log(`Building standalone offline HTML for ${game.title} (${game.slug})...`);
  execFileSync(vpBin, ["build", "--config", "vite.offline.config.ts"], {
    stdio: "inherit",
    env: { ...process.env, OFFLINE_GAME: game.slug },
  });
}
