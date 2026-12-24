import { useSyncExternalStore } from "react";
import {
  getPWAInstallServerSnapshot,
  getPWAInstallSnapshot,
  initPWAInstall,
  installPWAApp,
  isOfflineFileProtocol,
  isStandalonePWA,
  normalizeRoutePath,
  resolveStandaloneLaunchMode,
  subscribePWAInstall,
  type ResolveStandaloneLaunchModeOptions,
  type StandaloneLaunchMode,
  type StandaloneLaunchModeResult,
} from "@/lib/pwaInstallManager";
import { useRouteManifest, type RouteManifestMeta } from "./useRouteManifest";

export {
  initPWAInstall,
  isOfflineFileProtocol,
  isStandalonePWA,
  normalizeRoutePath,
  resolveStandaloneLaunchMode,
  useRouteManifest,
  type ResolveStandaloneLaunchModeOptions,
  type RouteManifestMeta,
  type StandaloneLaunchMode,
  type StandaloneLaunchModeResult,
};

export function usePWAInstall() {
  const snapshot = useSyncExternalStore(
    subscribePWAInstall,
    getPWAInstallSnapshot,
    getPWAInstallServerSnapshot,
  );

  return {
    ...snapshot,
    installApp: installPWAApp,
  };
}
