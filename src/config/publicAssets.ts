import { PUBLIC_ASSET_VERSIONS } from "virtual:public-asset-versions";
import { versionedAssetPath } from "./assetVersion";

export { PUBLIC_ASSET_VERSIONS };

/**
 * Returns `relPath` with `?v=<8-char hash>` when `relPath` matches a file under `public/`.
 */
export function versionedPublicAsset(relPath: string): string {
  return versionedAssetPath(relPath, PUBLIC_ASSET_VERSIONS);
}
