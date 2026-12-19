import {
  clampDim,
  clampMines,
  compute3BV,
  computeCounts,
  detectPreset,
  forEachNeighbor,
  MAX_DIM,
  MIN_DIM,
  PRESETS,
} from "./board";
import { applyMove, createMineSweeperGame, replayMineSweeperMoves } from "./game";
import type { CachedMineBoard, MineSweeperState, PresetId } from "./types";

export const MAX_REPLAY_URL_CHARS = 1200;
const CODEC_VERSION = 1;
const COMPACT_SEED_MIN = 100_000;
const COMPACT_SEED_MAX = 999_999;

function bitsNeeded(count: number): number {
  return count <= 1 ? 0 : 32 - Math.clz32(count - 1);
}

class BitWriter {
  private readonly bytes: number[] = [];
  private currentByte = 0;
  private bitCount = 0;

  write(value: number, bits: number): void {
    for (let i = bits - 1; i >= 0; i--) {
      this.currentByte = (this.currentByte << 1) | ((value >>> i) & 1);
      this.bitCount++;
      if (this.bitCount === 8) {
        this.bytes.push(this.currentByte);
        this.currentByte = 0;
        this.bitCount = 0;
      }
    }
  }

  toUint8Array(): Uint8Array {
    if (this.bitCount > 0) {
      this.bytes.push(this.currentByte << (8 - this.bitCount));
    }
    return Uint8Array.from(this.bytes);
  }
}

class BitReader {
  private byteIdx = 0;
  private bitIdx = 0;

  constructor(private readonly bytes: Uint8Array) {}

  read(bits: number): number | null {
    if (bits === 0) return 0;
    const totalRemaining = (this.bytes.length - this.byteIdx) * 8 - this.bitIdx;
    if (bits > totalRemaining) return null;

    let res = 0;
    for (let i = 0; i < bits; i++) {
      const bit = (this.bytes[this.byteIdx] >>> (7 - this.bitIdx)) & 1;
      res = ((res << 1) | bit) >>> 0;
      this.bitIdx++;
      if (this.bitIdx === 8) {
        this.byteIdx++;
        this.bitIdx = 0;
      }
    }
    return res;
  }
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(str: string): Uint8Array | null {
  if (!str || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
  try {
    const padded = str
      .replace(/-/g, "+")
      .replace(/_/g, "/")
      .padEnd(Math.ceil(str.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Deterministically ranks likely next moves using only permanent Minesweeper rules
 * (no CSP solver dependency, so future solver improvements never break old URLs).
 */
export function buildRankedCandidates(state: MineSweeperState, lastIdx: number): number[] {
  const { rows, cols, revealed, flagged, counts } = state;
  const total = rows * cols;
  const posTier = new Uint8Array(total);
  const negTier = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    if (revealed[i] !== 1 || counts[i] === 0) continue;

    let adjFlags = 0;
    let adjHidden = 0;
    forEachNeighbor(i, rows, cols, (n) => {
      if (revealed[n] === 0) {
        if (flagged[n] === 1) {
          adjFlags++;
          if (negTier[n] === 0) negTier[n] = 2;
        } else {
          adjHidden++;
          if (posTier[n] === 0) posTier[n] = 2;
          if (negTier[n] === 0) negTier[n] = 2;
        }
      }
    });

    if (adjHidden > 0 && adjFlags === counts[i]) {
      posTier[i] = 1;
      forEachNeighbor(i, rows, cols, (n) => {
        if (revealed[n] === 0 && flagged[n] === 0) {
          posTier[n] = 1;
        }
      });
    }

    if (adjHidden > 0 && adjFlags + adjHidden === counts[i]) {
      forEachNeighbor(i, rows, cols, (n) => {
        if (revealed[n] === 0 && flagged[n] === 0) {
          negTier[n] = 1;
        }
      });
    }
  }

  interface CandidateEntry {
    move: number;
    tier: number;
    dist: number;
    cellIdx: number;
    isNeg: number;
  }

  const lx = lastIdx >= 0 ? lastIdx % cols : 0;
  const ly = lastIdx >= 0 ? Math.floor(lastIdx / cols) : 0;
  const entries: CandidateEntry[] = [];

  for (let i = 0; i < total; i++) {
    const pt = posTier[i];
    const nt = negTier[i];
    if (pt === 0 && nt === 0) continue;
    const dist = lastIdx >= 0 ? Math.abs((i % cols) - lx) + Math.abs(Math.floor(i / cols) - ly) : 0;
    if (pt > 0) {
      entries.push({ move: i, tier: pt, dist, cellIdx: i, isNeg: 0 });
    }
    if (nt > 0) {
      entries.push({ move: -(i + 1), tier: nt, dist, cellIdx: i, isNeg: 1 });
    }
  }

  entries.sort(
    (a, b) => a.tier - b.tier || a.dist - b.dist || a.cellIdx - b.cellIdx || a.isNeg - b.isNeg,
  );

  return entries.map((e) => e.move);
}

function encodePresetCode(preset: PresetId): number {
  switch (preset) {
    case "beginner":
      return 0;
    case "intermediate":
      return 1;
    case "expert":
      return 2;
    default:
      return 3;
  }
}

function decodePresetCode(code: number): PresetId {
  switch (code) {
    case 0:
      return "beginner";
    case 1:
      return "intermediate";
    case 2:
      return "expert";
    default:
      return "custom";
  }
}

function hashMines(mines: Uint8Array): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < mines.length; i++) {
    h ^= mines[i];
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const encodeCache = new WeakMap<readonly number[], { key: string; code: string }>();

/**
 * Encodes a Mine Sweeper game's board config, seed, and move sequence into a compact Base64URL string.
 */
export function encodeMineSweeperReplay(state: MineSweeperState): string {
  if (state.moves.length === 0 || state.moves.length > 16_383) return "";

  const cacheKey = `${state.seed}:${state.rows}:${state.cols}:${state.minesCount}:${state.noGuess}:${state.generated ? hashMines(state.mines) : -1}`;
  const cached = encodeCache.get(state.moves);
  if (cached && cached.key === cacheKey) {
    return cached.code;
  }

  const writer = new BitWriter();
  writer.write(CODEC_VERSION, 3);

  const presetCode = encodePresetCode(state.preset);
  writer.write(presetCode, 2);
  if (presetCode === 3) {
    writer.write(state.rows - MIN_DIM, 6);
    writer.write(state.cols - MIN_DIM, 6);
    writer.write(state.minesCount, 10);
  }

  writer.write(state.noGuess ? 1 : 0, 1);

  const seed = state.seed >>> 0;
  if (seed >= COMPACT_SEED_MIN && seed <= COMPACT_SEED_MAX) {
    writer.write(1, 1);
    writer.write(seed - COMPACT_SEED_MIN, 20);
  } else {
    writer.write(0, 1);
    writer.write((seed >>> 16) & 0xffff, 16);
    writer.write(seed & 0xffff, 16);
  }

  // Embed the generated minefield so replay never depends on future generators.
  if (state.generated) {
    writer.write(1, 1);
    for (let i = 0; i < state.mines.length; i++) {
      writer.write(state.mines[i] === 1 ? 1 : 0, 1);
    }
  } else {
    writer.write(0, 1);
  }

  const moveCount = state.moves.length;
  if (moveCount < 128) {
    writer.write(0, 1);
    writer.write(moveCount, 7);
  } else {
    writer.write(1, 1);
    writer.write(moveCount, 14);
  }

  const total = state.rows * state.cols;
  const idxBits = bitsNeeded(total);
  const cachedBoard: CachedMineBoard | undefined = state.generated
    ? {
        firstClickIdx: state.firstClickIdx,
        mines: state.mines,
        counts: state.counts,
        threeBv: state.threeBv,
      }
    : undefined;

  let sim = createMineSweeperGame({
    preset: state.preset,
    rows: state.rows,
    cols: state.cols,
    mines: state.minesCount,
    seed,
    noGuess: state.noGuess,
  });
  let lastIdx = -1;

  for (let i = 0; i < moveCount; i++) {
    const m = state.moves[i];
    const isFlag = m < 0 ? 1 : 0;
    const cellIdx = m < 0 ? -(m + 1) : m;

    if (!sim.generated) {
      writer.write(isFlag, 1);
      writer.write(cellIdx, idxBits);
    } else {
      const candidates = buildRankedCandidates(sim, lastIdx);
      const rank = candidates.indexOf(m);
      if (rank === 0) {
        writer.write(0, 1);
      } else if (rank >= 1 && rank <= 4) {
        writer.write(0b10, 2);
        writer.write(rank - 1, 2);
      } else if (rank >= 5 && rank <= 20) {
        writer.write(0b110, 3);
        writer.write(rank - 5, 4);
      } else if (rank >= 21) {
        writer.write(0b1110, 4);
        writer.write(rank - 21, bitsNeeded(candidates.length - 21));
      } else {
        writer.write(0b1111, 4);
        writer.write(isFlag, 1);
        writer.write(cellIdx, idxBits);
      }
    }

    if (!sim.generated && m >= 0 && cachedBoard && cachedBoard.firstClickIdx === m) {
      sim = {
        ...sim,
        generated: true,
        firstClickIdx: m,
        mines: cachedBoard.mines,
        counts: cachedBoard.counts,
        threeBv: cachedBoard.threeBv,
      };
    }
    sim = applyMove(sim, m);
    lastIdx = cellIdx;
  }

  const code = bytesToBase64Url(writer.toUint8Array());
  encodeCache.set(state.moves, { key: cacheKey, code });
  return code;
}

/**
 * Decodes a compact Base64URL replay string back into a full `MineSweeperState` at `cursor`.
 * Returns `null` safely if the string is invalid, truncated, or uses an unsupported version.
 */
export function decodeMineSweeperReplay(code: string, cursor?: number): MineSweeperState | null {
  const bytes = base64UrlToBytes(code);
  if (!bytes) return null;
  const reader = new BitReader(bytes);

  const version = reader.read(3);
  if (version !== CODEC_VERSION) return null;

  const presetCode = reader.read(2);
  if (presetCode === null) return null;
  const rawPreset = decodePresetCode(presetCode);

  let rows: number;
  let cols: number;
  let minesCount: number;
  if (rawPreset === "custom") {
    const rOff = reader.read(6);
    const cOff = reader.read(6);
    const mVal = reader.read(10);
    if (rOff === null || cOff === null || mVal === null) return null;
    rows = rOff + MIN_DIM;
    cols = cOff + MIN_DIM;
    if (rows < MIN_DIM || rows > MAX_DIM || cols < MIN_DIM || cols > MAX_DIM) return null;
    minesCount = clampMines(mVal, rows, cols);
    if (minesCount !== mVal) return null;
  } else {
    const spec = PRESETS[rawPreset];
    rows = clampDim(spec.rows);
    cols = clampDim(spec.cols);
    minesCount = spec.mines;
  }

  const preset = detectPreset(rows, cols, minesCount);
  const noGuessBit = reader.read(1);
  if (noGuessBit === null) return null;
  const noGuess = noGuessBit === 1;

  const isCompactSeed = reader.read(1);
  if (isCompactSeed === null) return null;
  let seed: number;
  if (isCompactSeed === 1) {
    const offset = reader.read(20);
    if (offset === null) return null;
    seed = COMPACT_SEED_MIN + offset;
  } else {
    const hi = reader.read(16);
    const lo = reader.read(16);
    if (hi === null || lo === null) return null;
    seed = ((hi << 16) | lo) >>> 0;
  }

  const totalCells = rows * cols;
  let minesSnapshot: Uint8Array | null = null;
  const hasSnapshot = reader.read(1);
  if (hasSnapshot === null) return null;
  if (hasSnapshot === 1) {
    minesSnapshot = new Uint8Array(totalCells);
    for (let i = 0; i < totalCells; i++) {
      const bit = reader.read(1);
      if (bit === null) return null;
      minesSnapshot[i] = bit;
    }
  }

  const longCountFlag = reader.read(1);
  if (longCountFlag === null) return null;
  const moveCount = reader.read(longCountFlag === 0 ? 7 : 14);
  if (moveCount === null || moveCount === 0) return null;

  const total = rows * cols;
  const idxBits = bitsNeeded(total);

  let sim = createMineSweeperGame({
    preset,
    rows,
    cols,
    mines: minesCount,
    seed,
    noGuess,
  });
  let lastIdx = -1;
  const moves: number[] = [];

  for (let i = 0; i < moveCount; i++) {
    let move: number;
    if (!sim.generated) {
      const isFlag = reader.read(1);
      const cellIdx = reader.read(idxBits);
      if (isFlag === null || cellIdx === null || cellIdx >= total) return null;
      move = isFlag === 1 ? -(cellIdx + 1) : cellIdx;
    } else {
      const candidates = buildRankedCandidates(sim, lastIdx);
      const b0 = reader.read(1);
      if (b0 === null) return null;

      if (b0 === 0) {
        if (candidates.length === 0) return null;
        move = candidates[0];
      } else {
        const b1 = reader.read(1);
        if (b1 === null) return null;
        if (b1 === 0) {
          const offset = reader.read(2);
          if (offset === null) return null;
          const rank = 1 + offset;
          if (rank >= candidates.length) return null;
          move = candidates[rank];
        } else {
          const b2 = reader.read(1);
          if (b2 === null) return null;
          if (b2 === 0) {
            const offset = reader.read(4);
            if (offset === null) return null;
            const rank = 5 + offset;
            if (rank >= candidates.length) return null;
            move = candidates[rank];
          } else {
            const b3 = reader.read(1);
            if (b3 === null) return null;
            if (b3 === 0) {
              if (candidates.length <= 21) return null;
              const offset = reader.read(bitsNeeded(candidates.length - 21));
              if (offset === null) return null;
              const rank = 21 + offset;
              if (rank >= candidates.length) return null;
              move = candidates[rank];
            } else {
              const isFlag = reader.read(1);
              const cellIdx = reader.read(idxBits);
              if (isFlag === null || cellIdx === null || cellIdx >= total) return null;
              move = isFlag === 1 ? -(cellIdx + 1) : cellIdx;
            }
          }
        }
      }
    }

    if (!sim.generated && move >= 0 && minesSnapshot) {
      const counts = computeCounts(minesSnapshot, rows, cols);
      sim = {
        ...sim,
        generated: true,
        firstClickIdx: move,
        mines: minesSnapshot,
        counts,
        threeBv: compute3BV(minesSnapshot, counts, rows, cols),
      };
    }
    moves.push(move);
    sim = applyMove(sim, move);
    lastIdx = move < 0 ? -(move + 1) : move;
  }

  if (cursor === undefined || cursor >= moves.length) {
    return {
      ...sim,
      moves,
      cursor: moves.length,
    };
  }

  const cachedBoard: CachedMineBoard | undefined = sim.generated
    ? {
        firstClickIdx: sim.firstClickIdx,
        mines: sim.mines,
        counts: sim.counts,
        threeBv: sim.threeBv,
      }
    : undefined;
  return replayMineSweeperMoves(sim, moves, cursor, cachedBoard);
}
