import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfflineGameShell } from "@/components/shell/OfflineGameShell";
import { pinLocale } from "@/i18n/localeStore";
import { OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG } from "virtual:offline-locale";
import { useGameCopy } from "@/i18n/react";
import "@/index.css";
import { ChatNoirView } from "./ChatNoirView";
import { gameConfig } from "./game.config";

function OfflineChatNoir() {
  const copy = useGameCopy(gameConfig);
  return (
    <OfflineGameShell title={copy.title}>
      <ChatNoirView standalone />
    </OfflineGameShell>
  );
}

pinLocale(OFFLINE_LOCALE, OFFLINE_LOCALE_CATALOG);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfflineChatNoir />
  </StrictMode>,
);
