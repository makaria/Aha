export type GameRoutePath = "/Chat-Noir" | "/Mine-Sweeper" | "/Lava-Fountain";

export interface GameMeta {
  order?: number;
  to: GameRoutePath;
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  tag: string;
  themeColor: string;
  manifestPath: string;
  iconPath: string;
  appleIconPath: string;
  png192Path: string;
  png512Path: string;
  offlineHtmlPath?: string;
  offlineFilename?: string;
  offlineEntry?: string;
}

export interface GameConfigModule {
  gameConfig: GameMeta;
}

export function sortGames(games: readonly GameMeta[]): GameMeta[] {
  return [...games].sort(
    (a, b) => (a.order ?? 50) - (b.order ?? 50) || a.title.localeCompare(b.title),
  );
}
