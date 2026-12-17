/// <reference types="vite-plus/client" />

declare module "virtual:public-asset-versions" {
  export const PUBLIC_ASSET_VERSIONS: Readonly<Record<string, string>>;
}

declare module "virtual:offline-locale" {
  export const OFFLINE_LOCALE: string;
  export const OFFLINE_LOCALE_CATALOG: Readonly<Record<string, string>>;
}
