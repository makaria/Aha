import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfflineGameShell } from "@/components/shell/OfflineGameShell";
import type { UrlSyncAdapter } from "@/hooks/useGameSession";
import "@/index.css";
import type { LavaFountainSearchParams } from "./engine";
import { LavaFountainView } from "./LavaFountainView";

const NOOP_URL_ADAPTER: UrlSyncAdapter<LavaFountainSearchParams> = {
  search: {},
  pushSearch: () => {},
};

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfflineGameShell title="Lava Fountain">
      <LavaFountainView urlAdapter={NOOP_URL_ADAPTER} standalone />
    </OfflineGameShell>
  </StrictMode>,
);
