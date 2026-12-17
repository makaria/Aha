import { execFileSync } from "node:child_process";
import path from "node:path";
import { discoverGamesInNode } from "../src/config/games.node.ts";
import { discoverLocalesInNode } from "../src/i18n/locales.node.ts";

const vpBin = path.resolve("node_modules/.bin/vp");
const games = await discoverGamesInNode();
const locales = await discoverLocalesInNode();
const offlineGames = games.filter((game) => Boolean(game.offlineEntry));

for (const game of offlineGames) {
  for (const locale of locales) {
    console.log(
      `Building standalone offline HTML for ${game.title} (${game.slug}, ${locale.code})...`,
    );
    execFileSync(vpBin, ["build", "--config", "vite.offline.config.ts"], {
      stdio: "inherit",
      env: { ...process.env, OFFLINE_GAME: game.slug, OFFLINE_LOCALE: locale.code },
    });
  }
}
