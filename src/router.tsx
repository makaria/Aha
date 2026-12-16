import {
  createRootRoute,
  createRoute,
  createRouter,
  type ErrorComponentProps,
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
    <div
      role="status"
      className="flex min-h-[calc(100dvh-8rem)] flex-1 items-center justify-center py-16 text-sm text-ink-muted"
    >
      Loading game...
    </div>
  );
}

export function formatRouteError(
  error: unknown,
  componentStack?: string,
): { message: string; stack: string | null } {
  let message = "Unknown error";

  if (error instanceof Error) {
    const rawMsg = error.message.trim();
    const rawName = error.name.trim();
    if (rawMsg) {
      message = rawName && rawName !== "Error" ? `${rawName}: ${rawMsg}` : rawMsg;
    } else {
      message = rawName || "Unknown error";
    }
  } else if (typeof error === "string") {
    message = error.trim() || "Unknown error";
  } else if (
    error != null &&
    typeof error === "object" &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    message = (error as { message: string }).message.trim() || "Unknown error";
  } else if (error != null) {
    const str = String(error).trim();
    if (str === "[object Object]") {
      try {
        message = JSON.stringify(error, null, 2) || "Unknown error";
      } catch {
        message = str;
      }
    } else {
      message = str || "Unknown error";
    }
  }

  const stackParts: string[] = [];
  if (
    error != null &&
    typeof error === "object" &&
    "stack" in error &&
    typeof (error as { stack?: unknown }).stack === "string"
  ) {
    const rawStack = (error as { stack: string }).stack.trim();
    if (rawStack) {
      stackParts.push(rawStack);
    }
  }

  const trimmedComponentStack = componentStack?.trim();
  if (trimmedComponentStack) {
    stackParts.push(`Component stack:\n${trimmedComponentStack}`);
  }

  return {
    message,
    stack: stackParts.length > 0 ? stackParts.join("\n\n") : null,
  };
}

export function RouteErrorFallback({ error, info }: ErrorComponentProps) {
  const { message, stack } = formatRouteError(error, info?.componentStack);

  return (
    <div
      role="alert"
      className="flex min-h-[calc(100dvh-8rem)] flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center"
    >
      <p className="text-sm font-medium text-ink">
        Unable to load this game right now (you may be offline).
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="cursor-pointer rounded-lg bg-brand px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-hover"
      >
        Retry
      </button>
      <p className="max-w-2xl wrap-break-word text-xs font-medium text-ink-secondary">{message}</p>
      {stack ? (
        <pre className="w-full overflow-auto rounded-lg border border-line bg-subtle p-3 text-left font-mono text-xs leading-relaxed text-ink-secondary">
          <code>{stack}</code>
        </pre>
      ) : null}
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
