import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Navigate,
  type RouterHistory,
} from "@tanstack/react-router";
import { Layout } from "@/components";
import { validateChatNoirSearch } from "@/games/chat-noir/search";
import { validateLavaFountainSearch } from "@/games/lava-fountain/search";
import { validateMineSweeperSearch } from "@/games/mine-sweeper/search";
import { Home } from "@/pages/Home";

function PageFallback() {
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-1 items-center justify-center py-16 text-sm text-ink-muted">
      Loading game...
    </div>
  );
}

function RouteErrorFallback() {
  return (
    <div className="flex min-h-[calc(100dvh-8rem)] flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
      <p className="text-sm font-medium text-ink-secondary">
        Unable to load this game right now (you may be offline).
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="cursor-pointer rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
      >
        Retry
      </button>
    </div>
  );
}

const rootRoute = createRootRoute({
  component: Layout,
  notFoundComponent: () => <Navigate to="/" replace />,
});

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: Home,
});

export const chatNoirRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/Chat-Noir",
  validateSearch: validateChatNoirSearch,
  pendingComponent: PageFallback,
  errorComponent: RouteErrorFallback,
  component: lazyRouteComponent(() => import("@/games/chat-noir/ChatNoir")),
});

export const mineSweeperRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/Mine-Sweeper",
  validateSearch: validateMineSweeperSearch,
  pendingComponent: PageFallback,
  errorComponent: RouteErrorFallback,
  component: lazyRouteComponent(() => import("@/games/mine-sweeper/MineSweeper")),
});

export const lavaFountainRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/Lava-Fountain",
  validateSearch: validateLavaFountainSearch,
  pendingComponent: PageFallback,
  errorComponent: RouteErrorFallback,
  component: lazyRouteComponent(() => import("@/games/lava-fountain/LavaFountain")),
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  chatNoirRoute,
  mineSweeperRoute,
  lavaFountainRoute,
]);

export function createAppRouter(options?: { history?: RouterHistory; basepath?: string }) {
  return createRouter({
    routeTree,
    history: options?.history,
    basepath: options?.basepath,
    defaultPreload: "intent",
    defaultPendingMs: 150,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
