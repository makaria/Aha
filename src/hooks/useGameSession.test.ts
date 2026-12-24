import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createInMemoryPersistence, type GamePersistenceSpec } from "@/lib/gamePersistence";
import { createGameSessionController } from "@/lib/gameSessionController";
import { getRestoreIssues, resetRestoreIssuesForTests } from "@/lib/restoreNotice";
import { shouldRestoreActiveSession } from "./useGameSession";

interface TestConfig {
  size: number;
}

interface TestState {
  seed: number;
  size: number;
  moves: number[];
  cursor: number;
  done: boolean;
}

interface TestSearch {
  s?: number;
  sz?: number;
  t?: number;
}

type TestPayload = { seed: number; size: number };

const spec: GamePersistenceSpec<TestConfig, TestPayload, TestState> = {
  gameId: "test-session",
  configKey: "test-session:config",
  defaultConfig: { size: 5 },
  maxHistory: 2,
  parseConfig: (raw) => {
    if (!raw || typeof raw !== "object" || typeof (raw as TestConfig).size !== "number") {
      throw new Error("bad config");
    }
    return raw as TestConfig;
  },
  parseHistoryPayload: (raw) => {
    if (!raw || typeof raw !== "object" || typeof (raw as TestPayload).seed !== "number") {
      throw new Error("bad history");
    }
    return raw as TestPayload;
  },
  toHistoryPayload: (state) => (state.done ? { seed: state.seed, size: state.size } : null),
};

function makeController(options?: {
  initialSearch?: TestSearch;
  rawConfig?: unknown;
  rawHistory?: Array<{ id: number; playedAt: number; data: unknown }>;
  activeSession?: unknown;
  available?: boolean;
  onExternalSync?: () => void;
}) {
  const pushed: TestSearch[] = [];
  let currentSearch: TestSearch = options?.initialSearch ?? {};
  const persistence = createInMemoryPersistence(spec, {
    rawConfig: options?.rawConfig,
    rawHistory: options?.rawHistory,
    activeSession: options?.activeSession,
    available: options?.available ?? true,
  });

  const controller = createGameSessionController<
    TestState,
    TestConfig,
    TestPayload & { id: number; playedAt: number },
    TestSearch
  >({
    urlAdapter: {
      get search() {
        return currentSearch;
      },
      pushSearch: (next) => {
        currentSearch = next;
        pushed.push(next);
      },
    },
    persistence,
    defaultConfig: spec.defaultConfig,
    hasSearchParams: (s) => s.s !== undefined || s.sz !== undefined || s.t !== undefined,
    hasReplayParams: (s) => s.t !== undefined,
    searchEquals: (a, b) => a.s === b.s && a.sz === b.sz && a.t === b.t,
    stateToSearch: (state, opts) => ({
      s: state.seed,
      sz: state.size,
      ...(opts?.includeReplay || state.cursor < state.moves.length ? { t: state.cursor } : {}),
    }),
    parseRestoredSearch: (raw) => {
      if (!raw || typeof raw !== "object" || typeof (raw as TestSearch).s !== "number") {
        throw new Error("bad session");
      }
      return raw as TestSearch;
    },
    gameFromSearch: (s) => ({
      seed: s.s ?? 1,
      size: s.sz ?? 5,
      moves: s.t !== undefined ? [1, 2] : [],
      cursor: s.t ?? 0,
      done: false,
    }),
    gameFromConfig: (cfg) => ({
      seed: 100,
      size: cfg.size,
      moves: [],
      cursor: 0,
      done: false,
    }),
    canHydrateState: (s) => s.moves.length === 0 && !s.done,
    isInProgress: (s) => s.moves.length > 0 && !s.done,
    isReviewing: (s) => s.cursor < s.moves.length,
    onExternalSync: options?.onExternalSync,
    historyLimit: spec.maxHistory,
  });

  return { controller, pushed, persistence };
}

describe("shouldRestoreActiveSession", () => {
  const eq = (a: { s?: number }, b: { s?: number }) => a.s === b.s;

  it("restores on bare route when hydratable and no user commit or replay params", () => {
    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: false,
        hasInitialReplayParams: false,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 1 },
        savedBoardIdentity: { s: 2 },
        searchEquals: eq,
      }),
    ).toBe(true);
  });

  it("restores on URL with matching board identity, but skips when board identity differs or replay params exist", () => {
    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: true,
        hasInitialReplayParams: false,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 42 },
        savedBoardIdentity: { s: 42 },
        searchEquals: eq,
      }),
    ).toBe(true);

    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: true,
        hasInitialReplayParams: false,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 99 },
        savedBoardIdentity: { s: 42 },
        searchEquals: eq,
      }),
    ).toBe(false);

    expect(
      shouldRestoreActiveSession({
        hasInitialUrlParams: true,
        hasInitialReplayParams: true,
        userCommittedState: false,
        canHydrateState: true,
        initialBoardIdentity: { s: 42 },
        savedBoardIdentity: { s: 42 },
        searchEquals: eq,
      }),
    ).toBe(false);
  });
});

describe("createGameSessionController", () => {
  beforeEach(() => {
    resetRestoreIssuesForTests();
  });

  it("synchronously initializes config and initial board even when IndexedDB is unavailable", async () => {
    const { controller } = makeController({
      rawConfig: { size: 9 },
      available: false,
    });

    expect(controller.getSnapshot().config).toEqual({ size: 9 });
    expect(controller.getSnapshot().state.size).toBe(9);

    await controller.hydrateAsync();
    expect(controller.getSnapshot().storageAvailable).toBe(false);
    expect(controller.getSnapshot().config).toEqual({ size: 9 });
  });

  it("suppresses own URL push echoes and calls onExternalSync on browser Back/Forward", () => {
    const onExternalSync = vi.fn();
    const { controller, pushed } = makeController({ onExternalSync });

    controller.commitState({ seed: 222, size: 5, moves: [], cursor: 0, done: false });
    expect(pushed).toEqual([{ s: 222, sz: 5 }]);

    // Echo back from router should be ignored without calling onExternalSync.
    controller.syncExternalSearch({ s: 222, sz: 5 });
    expect(onExternalSync).not.toHaveBeenCalled();

    // External Back/Forward navigation triggers onExternalSync and updates state.
    controller.syncExternalSearch({ s: 333, sz: 7 });
    expect(onExternalSync).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().state).toMatchObject({ seed: 333, size: 7 });
  });

  it("commitMove keeps live URLs move-free unless branching from replay review", () => {
    const { controller, pushed } = makeController();

    // Live move (cursor === moves.length): does not push URL.
    controller.commitMove({ seed: 100, size: 5, moves: [1], cursor: 1, done: false });
    expect(pushed).toHaveLength(0);

    // Move while reviewing (cursor < moves.length): pushes URL.
    controller.commitState({ seed: 100, size: 5, moves: [1, 2], cursor: 1, done: false }, false);
    controller.commitMove({ seed: 100, size: 5, moves: [1, 2, 3], cursor: 3, done: false });
    expect(pushed).toEqual([{ s: 100, sz: 5 }]);
  });

  it("restores valid active session and reports restore issue on corrupt active session", async () => {
    const valid = makeController({ activeSession: { s: 777, sz: 6, t: 1 } });
    await valid.controller.hydrateAsync();
    expect(valid.controller.getSnapshot().state).toMatchObject({ seed: 777, size: 6, cursor: 1 });
    expect(getRestoreIssues()).toEqual([]);

    const corrupt = makeController({ activeSession: { bad: true } });
    await corrupt.controller.hydrateAsync();
    expect(corrupt.controller.getSnapshot().state.seed).toBe(100);
    expect(getRestoreIssues().map((i) => i.source)).toContain("session");
  });

  it("records completed games with capping, deletes single entries, and clears history", async () => {
    const { controller } = makeController();
    await controller.hydrateAsync();

    controller.recordCompletedGame({ seed: 1, size: 5, moves: [1], cursor: 1, done: true });
    controller.recordCompletedGame({ seed: 2, size: 5, moves: [1], cursor: 1, done: true });
    controller.recordCompletedGame({ seed: 3, size: 5, moves: [1], cursor: 1, done: true });
    await new Promise((r) => setTimeout(r, 10));

    expect(controller.getSnapshot().history.map((h) => h.seed)).toEqual([3, 2]);
    const firstId = controller.getSnapshot().history[0].id;
    await controller.deleteHistoryEntry(firstId);
    expect(controller.getSnapshot().history.map((h) => h.seed)).toEqual([2]);

    await controller.clearHistory();
    expect(controller.getSnapshot().history).toEqual([]);
  });

  it("recovers cleanly across React StrictMode unmount and remount", async () => {
    const { controller } = makeController({ activeSession: { s: 555, sz: 6, t: 1 } });
    const first = controller.mount();
    first.cleanup();
    await first.promise;
    // First mount was cancelled before committing.
    expect(controller.getSnapshot().storageAvailable).toBe(false);

    const second = controller.mount();
    await second.promise;
    expect(controller.getSnapshot().storageAvailable).toBe(true);
    expect(controller.getSnapshot().state).toMatchObject({ seed: 555, size: 6, cursor: 1 });

    controller.recordCompletedGame({ seed: 555, size: 6, moves: [1], cursor: 1, done: true });
    await new Promise((r) => setTimeout(r, 10));
    expect(controller.getSnapshot().history).toHaveLength(1);
    second.cleanup();
  });
});
