import { useRouteUrlAdapter } from "@/hooks/useRouteUrlAdapter";
import { MineSweeperView } from "./MineSweeperView";
import type { MineSweeperSearch } from "./search";

export default function MineSweeper() {
  const urlAdapter = useRouteUrlAdapter<MineSweeperSearch>("/Mine-Sweeper");
  return <MineSweeperView urlAdapter={urlAdapter} />;
}
