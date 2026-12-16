import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { OfflineGameShell } from "@/components/shell/OfflineGameShell";
import "@/index.css";
import { ChatNoirView } from "./ChatNoirView";
import { NOOP_URL_ADAPTER } from "./hooks/useChatNoirSession";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <OfflineGameShell title="Chat Noir">
      <ChatNoirView urlAdapter={NOOP_URL_ADAPTER} standalone />
    </OfflineGameShell>
  </StrictMode>,
);
