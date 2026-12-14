import { useRouteUrlAdapter } from "@/hooks/useRouteUrlAdapter";
import { ChatNoirView } from "./ChatNoirView";
import type { ChatNoirSearch } from "./search";

export default function ChatNoir() {
  const urlAdapter = useRouteUrlAdapter<ChatNoirSearch>("/Chat-Noir");
  return <ChatNoirView urlAdapter={urlAdapter} />;
}
