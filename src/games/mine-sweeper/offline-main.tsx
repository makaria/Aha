import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfflineGameShell } from "@/components/shell/OfflineGameShell";
import "@/index.css";
import { NOOP_URL_ADAPTER } from "./hooks/useMineSweeperSession";
import { MineSweeperView } from "./MineSweeperView";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfflineGameShell title="Mine Sweeper">
      <MineSweeperView urlAdapter={NOOP_URL_ADAPTER} standalone />
    </OfflineGameShell>
  </StrictMode>,
);
