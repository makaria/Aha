import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfflineGameShell } from "@/components/shell/OfflineGameShell";
import { pinLocale } from "@/i18n/localeStore";
import { OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG } from "virtual:offline-locale";
import { useGameCopy } from "@/i18n/gameCopy";
import "@/index.css";
import { NOOP_URL_ADAPTER } from "./hooks/useMineSweeperSession";
import { MineSweeperView } from "./MineSweeperView";
import { gameConfig } from "./game.config";

function OfflineMineSweeper() {
  const copy = useGameCopy(gameConfig);
  return (
    <OfflineGameShell title={copy.title}>
      <MineSweeperView urlAdapter={NOOP_URL_ADAPTER} standalone />
    </OfflineGameShell>
  );
}

pinLocale(OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfflineMineSweeper />
  </StrictMode>,
);
