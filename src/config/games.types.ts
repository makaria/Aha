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
