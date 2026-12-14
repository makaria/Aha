/// <reference types="vite-plus/client" />

declare module "virtual:public-asset-versions" {
  export const PUBLIC_ASSET_VERSIONS: Readonly<Record<string, string>>;
}
