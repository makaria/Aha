import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfflineGameShell } from "@/components/shell/OfflineGameShell";
import { pinLocale } from "@/i18n/localeStore";
import { OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG } from "virtual:offline-locale";
import type { UrlSyncAdapter } from "@/hooks/useGameSession";
import { useGameCopy } from "@/i18n/gameCopy";
import "@/index.css";
import type { LavaFountainSearchParams } from "./engine";
import { LavaFountainView } from "./LavaFountainView";
import { gameConfig } from "./game.config";

const NOOP_URL_ADAPTER: UrlSyncAdapter<LavaFountainSearchParams> = {
  search: {},
  pushSearch: () => {},
};

function OfflineLavaFountain() {
  const copy = useGameCopy(gameConfig);
  return (
    <OfflineGameShell title={copy.title}>
      <LavaFountainView urlAdapter={NOOP_URL_ADAPTER} standalone />
    </OfflineGameShell>
  );
}

pinLocale(OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfflineLavaFountain />
  </StrictMode>,
);
