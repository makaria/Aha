import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import type { GameRoutePath } from "@/config/games.types";
import type { UrlSyncAdapter } from "./useGameSession";

/**
 * Shared TanStack Router adapter bridging a route's validated search params to any router-free
 * `<Game>View` accepting `UrlSyncAdapter<TSearch>`.
 */
export function useRouteUrlAdapter<TSearch extends object>(
  from: GameRoutePath,
): UrlSyncAdapter<TSearch> {
  const search = useSearch({ from }) as unknown as TSearch;
  const navigate = useNavigate({ from });

  const pushSearch = useCallback(
    (next: TSearch) => {
      void navigate({
        search: next as never,
        replace: true,
        resetScroll: false,
      });
    },
    [navigate],
  );

  return useMemo(() => ({ search, pushSearch }), [search, pushSearch]);
}
