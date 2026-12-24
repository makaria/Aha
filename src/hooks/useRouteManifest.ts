import { useEffect } from "react";
import { versionedPublicAsset } from "@/config/publicAssets";
import {
  clearDeferredPWAInstallPrompt,
  isOfflineFileProtocol,
  isStandalonePWA,
} from "@/lib/pwaInstallManager";

export interface RouteManifestMeta {
  manifestPath: string;
  iconPath: string;
  appleIconPath: string;
  themeColor: string;
  shortTitle: string;
  /** Active locale (re-runs the manifest swap when the language changes). */
  locale?: string;
}

function updateLinkHref(selector: string, nextHref: string, replaceNode = false): boolean {
  const link = document.querySelector<HTMLLinkElement>(selector);
  if (!link || link.getAttribute("href") === nextHref) {
    return false;
  }
  if (replaceNode) {
    const fresh = link.cloneNode(false) as HTMLLinkElement;
    fresh.setAttribute("href", nextHref);
    link.replaceWith(fresh);
  } else {
    link.setAttribute("href", nextHref);
  }
  return true;
}

function updateMetaContent(selector: string, nextContent: string): void {
  const meta = document.querySelector<HTMLMetaElement>(selector);
  if (meta && meta.getAttribute("content") !== nextContent) {
    meta.setAttribute("content", nextContent);
  }
}

/**
 * Syncs `<link rel="manifest">`, SVG/Apple icons, light `theme-color`, and `apple-mobile-web-app-title`
 * with the active route so each game can be installed as its own standalone PWA while `/` installs the full Aha! suite.
 */
export function useRouteManifest({
  manifestPath,
  iconPath,
  appleIconPath,
  themeColor,
  shortTitle,
  locale,
}: RouteManifestMeta) {
  useEffect(() => {
    if (typeof document === "undefined" || isOfflineFileProtocol()) return;

    const base = import.meta.env.BASE_URL;
    const standalone = isStandalonePWA();

    // Keep the installed PWA's manifest and Apple install metadata stable across in-app
    // navigation so iOS/WebKit never re-evaluates a narrower per-game scope mid-session.
    if (!standalone) {
      const manifestChanged = updateLinkHref(
        'link[rel="manifest"]',
        `${base}${manifestPath}`,
        true,
      );
      if (manifestChanged) {
        clearDeferredPWAInstallPrompt();
      }

      updateLinkHref(
        'link[rel="apple-touch-icon"]',
        `${base}${versionedPublicAsset(appleIconPath)}`,
        true,
      );
      updateMetaContent('meta[name="apple-mobile-web-app-title"]', shortTitle);
    }

    updateLinkHref(
      'link[rel="icon"][type="image/svg+xml"]',
      `${base}${versionedPublicAsset(iconPath)}`,
      true,
    );
    updateMetaContent(
      'meta[name="theme-color"][media="(prefers-color-scheme: light)"]',
      themeColor,
    );
  }, [manifestPath, iconPath, appleIconPath, themeColor, shortTitle, locale]);
}
