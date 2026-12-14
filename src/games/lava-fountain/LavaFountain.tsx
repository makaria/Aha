import { useRouteUrlAdapter } from "@/hooks/useRouteUrlAdapter";
import type { LavaFountainSearchParams } from "./engine";
import { LavaFountainView } from "./LavaFountainView";

export default function LavaFountain() {
  const urlAdapter = useRouteUrlAdapter<LavaFountainSearchParams>("/Lava-Fountain");
  return <LavaFountainView urlAdapter={urlAdapter} />;
}
