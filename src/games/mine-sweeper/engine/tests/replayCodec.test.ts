import { describe, expect, it } from "vite-plus/test";
import {
  analyzeBoard,
  buildMineSweeperShareUrl,
  chordCell,
  createMineSweeperGame,
  decodeMineSweeperReplay,
  encodeMineSweeperReplay,
  gameFromSearch,
  hasSearchParams,
  parseMineSweeperConfig,
  parseMineSweeperHistoryPayload,
  parseMineSweeperSearch,
  revealCell,
  seekStep,
  stateToSearch,
  toggleFlag,
  toIndex,
  type MineSweeperState,
} from "../index";
import { parseMineSweeperSearchParams } from "../../search";

function playAutoMoves(initial: MineSweeperState, maxSteps: number): MineSweeperState {
  let state = initial;
  for (let step = 0; step < maxSteps && state.status === "playing"; step++) {
    const analysis = analyzeBoard(state);
    if (!analysis.hint) break;
    const { cellIdx, action } = analysis.hint;
    state = action === "flag" ? toggleFlag(state, cellIdx) : revealCell(state, cellIdx);
  }
  return state;
}

describe("Mine Sweeper compact replay codec & URL sharing", () => {
  it("roundtrips Beginner, Intermediate, Expert, Custom, Classic, and 32-bit seeds", () => {
    const cases: Array<{
      label: string;
      state: MineSweeperState;
      maxLen?: number;
    }> = [];

    // 1. Beginner win/play with auto-solver moves
    const begStart = revealCell(
      createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true }),
      toIndex(4, 4, 9),
    );
    cases.push({ label: "beginner", state: playAutoMoves(begStart, 40), maxLen: 70 });

    // 2. Intermediate
    const intStart = revealCell(
      createMineSweeperGame({ preset: "intermediate", seed: 654321, noGuess: true }),
      toIndex(8, 8, 16),
    );
    cases.push({ label: "intermediate", state: playAutoMoves(intStart, 80) });

    // 3. Expert (~100+ moves)
    const expStart = revealCell(
      createMineSweeperGame({ preset: "expert", seed: 424242, noGuess: true }),
      toIndex(15, 8, 30),
    );
    const expPlayed = playAutoMoves(expStart, 120);
    cases.push({ label: "expert", state: expPlayed });

    // 4. Custom 12x18 with 35 mines, Classic (noGuess: false), 32-bit seed
    let custom = createMineSweeperGame({
      preset: "custom",
      rows: 12,
      cols: 18,
      mines: 35,
      seed: 0xdeadbeef,
      noGuess: false,
    });
    custom = revealCell(custom, toIndex(9, 6, 18));
    custom = playAutoMoves(custom, 25);
    cases.push({ label: "custom-classic-32bit", state: custom });

    for (const { label, state, maxLen } of cases) {
      const encoded = encodeMineSweeperReplay(state);
      expect(encoded.length, `${label} should encode non-empty`).toBeGreaterThan(0);
      if (maxLen !== undefined) {
        expect(encoded.length, `${label} compact length`).toBeLessThan(maxLen);
      }

      const decoded = decodeMineSweeperReplay(encoded);
      expect(decoded, `${label} decode`).not.toBeNull();
      expect(decoded!.seed).toBe(state.seed);
      expect(decoded!.rows).toBe(state.rows);
      expect(decoded!.cols).toBe(state.cols);
      expect(decoded!.minesCount).toBe(state.minesCount);
      expect(decoded!.noGuess).toBe(state.noGuess);
      expect(decoded!.status).toBe(state.status);
      expect(decoded!.revealedCount).toBe(state.revealedCount);
      expect(decoded!.flaggedCount).toBe(state.flaggedCount);
      expect(decoded!.moves).toEqual(state.moves);
      expect(Array.from(decoded!.revealed)).toEqual(Array.from(state.revealed));
      expect(Array.from(decoded!.flagged)).toEqual(Array.from(state.flagged));
    }

    // Expert replay should be significantly shorter than naive 2-byte/move base64 (~2.67 chars/move)
    const expEncoded = encodeMineSweeperReplay(expPlayed);
    expect(expEncoded.length).toBeLessThan(expPlayed.moves.length * 2.6);
  });

  it("handles flags before first click, unflags, successful chords, losing chords, and interior guesses", () => {
    let state = createMineSweeperGame({ preset: "beginner", seed: 555555, noGuess: true });
    // Flag before first click
    state = toggleFlag(state, toIndex(0, 0, 9));
    // Unflag
    state = toggleFlag(state, toIndex(0, 0, 9));
    // First click
    state = revealCell(state, toIndex(4, 4, 9));
    // Interior guess far from frontier (corner)
    if (state.revealed[toIndex(0, 8, 9)] === 0 && state.mines[toIndex(0, 8, 9)] === 0) {
      state = revealCell(state, toIndex(0, 8, 9));
    }

    // Find a revealed numbered cell whose adjacent mines we can flag, then chord
    for (let i = 0; i < state.rows * state.cols; i++) {
      if (state.revealed[i] === 1 && state.counts[i] > 0) {
        const x = i % state.cols;
        const y = Math.floor(i / state.cols);
        const adjMines: number[] = [];
        let valid = true;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= state.cols || ny < 0 || ny >= state.rows) continue;
            const nIdx = toIndex(nx, ny, state.cols);
            if (state.mines[nIdx] === 1 && state.flagged[nIdx] === 0) {
              adjMines.push(nIdx);
            } else if (state.flagged[nIdx] === 1 && state.mines[nIdx] === 0) {
              valid = false;
            }
          }
        }
        if (valid && adjMines.length > 0) {
          for (const mIdx of adjMines) {
            state = toggleFlag(state, mIdx);
          }
          const afterChord = chordCell(state, i);
          if (afterChord !== state) {
            state = afterChord;
            break;
          }
        }
      }
    }

    const encoded = encodeMineSweeperReplay(state);
    const decoded = decodeMineSweeperReplay(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.moves).toEqual(state.moves);
    expect(decoded!.revealedCount).toBe(state.revealedCount);
    expect(decoded!.flaggedCount).toBe(state.flaggedCount);

    // Also verify losing chord roundtrip (misplaced flag)
    let loseBase = revealCell(
      createMineSweeperGame({ preset: "beginner", seed: 555555, noGuess: true }),
      toIndex(4, 4, 9),
    );
    let lostByChord: MineSweeperState | null = null;
    for (let i = 0; i < loseBase.rows * loseBase.cols && !lostByChord; i++) {
      if (loseBase.revealed[i] === 1 && loseBase.counts[i] === 1) {
        const x = i % loseBase.cols;
        const y = Math.floor(i / loseBase.cols);
        let safeHidden = -1;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= loseBase.cols || ny < 0 || ny >= loseBase.rows) continue;
            const nIdx = toIndex(nx, ny, loseBase.cols);
            if (loseBase.revealed[nIdx] === 0 && loseBase.mines[nIdx] === 0) {
              safeHidden = nIdx;
            }
          }
        }
        if (safeHidden !== -1) {
          const flaggedWrong = toggleFlag(loseBase, safeHidden);
          const candidate = chordCell(flaggedWrong, i);
          if (candidate.status === "lose") {
            lostByChord = candidate;
          }
        }
      }
    }
    expect(lostByChord).not.toBeNull();
    const loseEncoded = encodeMineSweeperReplay(lostByChord!);
    const loseDecoded = decodeMineSweeperReplay(loseEncoded);
    expect(loseDecoded).not.toBeNull();
    expect(loseDecoded!.status).toBe("lose");
    expect(loseDecoded!.explodedIdx).toBe(lostByChord!.explodedIdx);
    expect(loseDecoded!.moves).toEqual(lostByChord!.moves);
  });

  it("keeps live stateToSearch minimal while buildMineSweeperShareUrl shares mid-game and scrubbed replays", () => {
    let state = createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true });
    state = revealCell(state, toIndex(4, 4, 9));
    // Live first click keeps minimal { s, p } without ?f=
    const liveSearch = stateToSearch(state);
    expect(liveSearch.g).toBeUndefined();
    expect(liveSearch.f).toBeUndefined();
    expect(gameFromSearch({ p: "beginner", s: 123456, f: 40 }).firstClickIdx).toBe(40);

    state = playAutoMoves(state, 5);
    expect(state.status).toBe("playing");

    // Still playing -> stateToSearch omits g, but buildMineSweeperShareUrl lazily generates ?g=...
    expect(stateToSearch(state).g).toBeUndefined();
    const shareUrl = buildMineSweeperShareUrl(
      state,
      "https://aha.example/Mine-Sweeper?p=beginner&s=123456&f=40",
    );
    const parsedUrl = new URL(shareUrl);
    expect(parsedUrl.searchParams.get("g")).toBeTruthy();
    expect(parsedUrl.searchParams.get("f")).toBeNull();
    expect(parsedUrl.searchParams.get("t")).toBeNull();

    const search = parseMineSweeperSearchParams(
      Object.fromEntries(parsedUrl.searchParams.entries()),
    );
    const restored = gameFromSearch(search);
    expect(restored.status).toBe("playing");
    expect(restored.moves).toEqual(state.moves);
    expect(restored.revealedCount).toBe(state.revealedCount);

    // Scrubbing to step 2 adds &t=2 and restores at step 2
    const scrubbed = seekStep(state, 2);
    expect(scrubbed.cursor).toBe(2);
    const scrubbedUrl = new URL(buildMineSweeperShareUrl(scrubbed, shareUrl));
    expect(scrubbedUrl.searchParams.get("t")).toBe("2");
    const restoredScrubbed = gameFromSearch(
      parseMineSweeperSearchParams(Object.fromEntries(scrubbedUrl.searchParams.entries())),
    );
    expect(restoredScrubbed.cursor).toBe(2);
    expect(restoredScrubbed.moves).toEqual(state.moves);
  });

  it("supports seekStep forward/backward and branching from cursor 0 or mid-replay", () => {
    let state = createMineSweeperGame({ preset: "beginner", seed: 123456, noGuess: true });
    state = revealCell(state, toIndex(4, 4, 9));
    state = playAutoMoves(state, 6);
    const totalMoves = state.moves.length;
    expect(totalMoves).toBeGreaterThan(2);

    const step1 = seekStep(state, 1);
    expect(step1.cursor).toBe(1);
    expect(step1.moves.length).toBe(totalMoves);

    // Branch from step 0 onto a different opening cell
    const step0 = seekStep(state, 0);
    expect(step0.status).toBe("ready");
    expect(step0.generated).toBe(false);
    const branched = revealCell(step0, toIndex(1, 1, 9));
    expect(branched.moves).toEqual([toIndex(1, 1, 9)]);
    expect(branched.cursor).toBe(1);
  });

  it("strictly parses restored search, config, and history data", () => {
    expect(parseMineSweeperSearch({ p: "beginner", s: 123, f: 40 })).toEqual({
      p: "beginner",
      s: 123,
      f: 40,
    });
    expect(() => parseMineSweeperSearch({ p: "bogus" })).toThrow();
    expect(() => parseMineSweeperSearch({ r: -5 })).toThrow();
    expect(() => parseMineSweeperSearch({ c: 99999 })).toThrow();
    expect(() => parseMineSweeperSearch({ ng: 7 })).toThrow();
    expect(() => parseMineSweeperSearch({ g: 123 })).toThrow();
    expect(() => gameFromSearch({ p: "bogus", r: -5, c: 99999 } as never)).toThrow();

    expect(
      parseMineSweeperConfig({
        preset: "beginner",
        rows: 9,
        cols: 9,
        mines: 10,
        noGuess: true,
        showProbabilities: false,
        showDeduced: false,
        showSolverMind: false,
        showDailyButton: true,
        showActionBar: true,
        showHintButton: false,
        showReplayBar: false,
        showGameOverBanner: true,
        keyboardShortcuts: true,
      }),
    ).toMatchObject({ preset: "beginner", rows: 9, cols: 9, mines: 10 });
    expect(parseMineSweeperConfig({})).toMatchObject({
      preset: "beginner",
      rows: 9,
      cols: 9,
      showDailyButton: false,
      showActionBar: true,
      showHintButton: false,
      showReplayBar: false,
      showGameOverBanner: true,
    });
    expect(
      parseMineSweeperConfig({ preset: "custom", rows: 20, cols: 25, mines: 30 }),
    ).toMatchObject({
      preset: "custom",
      rows: 20,
      cols: 25,
      mines: 30,
    });
    expect(() => parseMineSweeperConfig({ preset: "bogus" })).toThrow();
    expect(() => parseMineSweeperConfig({ preset: "beginner", rows: 20 })).toThrow();
    expect(() => parseMineSweeperConfig({ preset: "custom", rows: 999 })).toThrow();
    expect(() => parseMineSweeperConfig({ noGuess: "no" })).toThrow();

    let histState = createMineSweeperGame({ preset: "beginner", seed: 42, noGuess: true });
    histState = revealCell(histState, 40);
    const validHistory = {
      seed: 42,
      preset: "beginner" as const,
      rows: 9,
      cols: 9,
      mines: 10,
      noGuess: true,
      outcome: "win" as const,
      elapsedMs: 1234,
      threeBv: 12,
      clicks: 20,
      firstClickIdx: 40,
      g: encodeMineSweeperReplay(histState),
    };
    expect(parseMineSweeperHistoryPayload(validHistory)).toEqual(validHistory);
    expect(() => parseMineSweeperHistoryPayload({ ...validHistory, preset: "bogus" })).toThrow();
    expect(() => parseMineSweeperHistoryPayload({ ...validHistory, g: "bad!" })).toThrow();
    expect(() => parseMineSweeperHistoryPayload({ ...validHistory, g: "AAAA" })).toThrow();
    expect(() => parseMineSweeperHistoryPayload({ ...validHistory, outcome: "playing" })).toThrow();
    expect(() => parseMineSweeperHistoryPayload({ ...validHistory, rows: 2 })).toThrow();
  });

  it("rejects corrupted replay strings strictly in gameFromSearch and detects t in hasSearchParams", () => {
    expect(decodeMineSweeperReplay("")).toBeNull();
    expect(decodeMineSweeperReplay("not!valid!base64")).toBeNull();
    expect(decodeMineSweeperReplay("AAAA")).toBeNull();
    expect(decodeMineSweeperReplay("I")).toBeNull();

    expect(() => gameFromSearch({ g: "invalid!", p: "beginner", s: 123456 })).toThrow();
    expect(() => gameFromSearch({ g: "invalid!" })).toThrow();
    expect(hasSearchParams({ t: 2 })).toBe(true);
    expect(hasSearchParams({})).toBe(false);
  });

  it("throws in parseMineSweeperSearchParams on invalid known params while ignoring unknown keys", () => {
    expect(() => parseMineSweeperSearchParams({ p: "bogus" })).toThrow();
    expect(() => parseMineSweeperSearchParams({ r: "999" })).toThrow();
    expect(() => parseMineSweeperSearchParams({ p: "custom", r: "5", c: "5", m: "999" })).toThrow();
    expect(() => parseMineSweeperSearchParams({ ng: "7" })).toThrow();
    expect(parseMineSweeperSearchParams({ launch: "suite" })).toEqual({});
    expect(parseMineSweeperSearchParams({ p: "beginner", s: "123", launch: "suite" })).toEqual({
      p: "beginner",
      s: 123,
    });
  });
});
