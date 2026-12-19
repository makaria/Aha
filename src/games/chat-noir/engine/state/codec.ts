import { EVEN_ROW_DX, EVEN_ROW_DY, ODD_ROW_DX, ODD_ROW_DY } from "../hex";

const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

const B64_DECODE = new Int8Array(128).fill(-1);
for (let i = 0; i < B64_ALPHABET.length; i++) {
  B64_DECODE[B64_ALPHABET.charCodeAt(i)] = i;
}

/** Frozen neighbor order matching `engine/hex.ts` (must never change once encoded in URLs). */
export const CAT_DIR_DX: readonly (readonly number[])[] = [EVEN_ROW_DX, ODD_ROW_DX];
export const CAT_DIR_DY: readonly (readonly number[])[] = [EVEN_ROW_DY, ODD_ROW_DY];

class BitWriter {
  private buf = 0;
  private bits = 0;
  private out = "";

  write(value: number, width: number): void {
    for (let i = width - 1; i >= 0; i--) {
      this.buf = (this.buf << 1) | ((value >>> i) & 1);
      this.bits++;
      if (this.bits === 6) {
        this.out += B64_ALPHABET[this.buf];
        this.buf = 0;
        this.bits = 0;
      }
    }
  }

  finish(): string {
    if (this.bits > 0) {
      this.out += B64_ALPHABET[this.buf << (6 - this.bits)];
      this.buf = 0;
      this.bits = 0;
    }
    return this.out;
  }
}

class BitReader {
  private readonly codes: Uint8Array;
  private readonly totalBits: number;
  private pos = 0;

  constructor(encoded: string) {
    this.codes = new Uint8Array(encoded.length);
    for (let i = 0; i < encoded.length; i++) {
      const cc = encoded.charCodeAt(i);
      const val = cc < 128 ? B64_DECODE[cc] : -1;
      if (val < 0) throw new Error(`Invalid Base64url char at ${i}`);
      this.codes[i] = val;
    }
    this.totalBits = encoded.length * 6;
  }

  remaining(): number {
    return this.totalBits - this.pos;
  }

  read(width: number): number {
    if (this.pos + width > this.totalBits) return -1;
    let val = 0;
    for (let i = 0; i < width; i++) {
      const charIdx = Math.floor(this.pos / 6);
      const bitOffset = 5 - (this.pos % 6);
      val = (val << 1) | ((this.codes[charIdx] >>> bitOffset) & 1);
      this.pos++;
    }
    return val;
  }

  /** Rejects non-zero padding bits left after the logical payload ends. */
  assertZeroPadding(): void {
    while (this.remaining() > 0) {
      if (this.read(1) !== 0) throw new Error("Non-zero trailing padding bits");
    }
  }
}

/** Adaptive width, clamped to >= 6 so Base64url padding can never form a phantom index. */
export function bitsPerCell(size: number): number {
  if (size <= 64) return 6;
  return Math.ceil(Math.log2(size));
}

/** Converts an adjacent hex step into canonical direction 0..5 (engine neighbor order). */
export function stepToCatDir(cols: number, from: number, to: number): number {
  const r = Math.floor(from / cols);
  const c = from - r * cols;
  const tr = Math.floor(to / cols);
  const tc = to - tr * cols;
  const dr = tr - r;
  const dc = tc - c;
  const parity = r & 1;
  const dx = CAT_DIR_DX[parity];
  const dy = CAT_DIR_DY[parity];
  for (let d = 0; d < 6; d++) {
    if (dx[d] === dc && dy[d] === dr) return d;
  }
  throw new Error(`Non-adjacent cat step: ${from} -> ${to}`);
}

/** Applies canonical direction 0..5 from a hex cell; returns -1 if out of bounds. */
export function applyCatDir(rows: number, cols: number, from: number, dir: number): number {
  if (dir < 0 || dir > 5) return -1;
  const r = Math.floor(from / cols);
  const c = from - r * cols;
  const parity = r & 1;
  const nr = r + CAT_DIR_DY[parity][dir];
  const nc = c + CAT_DIR_DX[parity][dir];
  if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) return -1;
  return nr * cols + nc;
}

/**
 * Encodes initial walls:
 * 1-bit mode: 0 = sparse b-bit cell indices, 1 = dense N-bit bitmask.
 * Empty wall set is encoded as an empty string.
 */
export function encodeWalls(blocked: Uint8Array): string {
  const size = blocked.length;
  const indices: number[] = [];
  for (let i = 0; i < size; i++) {
    if (blocked[i] !== 0) indices.push(i);
  }
  if (indices.length === 0) return "";

  const b = bitsPerCell(size);
  const useDense = size < indices.length * b;
  const writer = new BitWriter();
  if (useDense) {
    writer.write(1, 1);
    for (let i = 0; i < size; i++) writer.write(blocked[i] !== 0 ? 1 : 0, 1);
  } else {
    writer.write(0, 1);
    for (let i = 0; i < indices.length; i++) writer.write(indices[i], b);
  }
  return writer.finish();
}

export function decodeWalls(encoded: string, size: number): Uint8Array {
  const blocked = new Uint8Array(size);
  if (!encoded) return blocked;

  const reader = new BitReader(encoded);
  const mode = reader.read(1);
  if (mode < 0) throw new Error("Truncated wall header");

  if (mode === 1) {
    for (let i = 0; i < size; i++) {
      const bit = reader.read(1);
      if (bit < 0) throw new Error("Truncated dense wall bitmask");
      blocked[i] = bit;
    }
    reader.assertZeroPadding();
    return blocked;
  }

  const b = bitsPerCell(size);
  while (reader.remaining() >= b) {
    const idx = reader.read(b);
    if (idx < 0) throw new Error("Truncated wall index");
    if (idx >= size) throw new Error(`Wall index out of range: ${idx}`);
    if (blocked[idx] !== 0) throw new Error(`Duplicate wall index: ${idx}`);
    blocked[idx] = 1;
  }
  reader.assertZeroPadding();
  return blocked;
}

export function encodeUserMoves(moves: readonly number[], size: number): string {
  if (moves.length === 0) return "";
  const b = bitsPerCell(size);
  const writer = new BitWriter();
  for (let i = 0; i < moves.length; i++) {
    const move = moves[i];
    if (!Number.isInteger(move) || move < 0 || move >= size) {
      throw new Error(`Invalid move index: ${move}`);
    }
    writer.write(move, b);
  }
  return writer.finish();
}

export function decodeUserMoves(encoded: string, size: number): number[] {
  if (!encoded) return [];
  const b = bitsPerCell(size);
  const reader = new BitReader(encoded);
  const moves: number[] = [];
  while (reader.remaining() >= b) {
    const idx = reader.read(b);
    if (idx < 0) throw new Error("Truncated move index");
    if (idx >= size) throw new Error(`Move out of range: ${idx}`);
    moves.push(idx);
  }
  reader.assertZeroPadding();
  return moves;
}

/**
 * Encodes cat path [startCat, step1, step2, ...] as 3-bit directions.
 * Code 7 marks a trapped cat (terminal step with `null` catAfter); 0 is Base64 padding sentinel.
 */
export function encodeCatMoves(cols: number, catPath: readonly (number | null)[]): string {
  if (catPath.length <= 1) return "";
  const writer = new BitWriter();
  for (let i = 1; i < catPath.length; i++) {
    const prev = catPath[i - 1];
    const cur = catPath[i];
    if (prev === null) throw new Error("Cat moves after trapped sentinel");
    if (cur === null) {
      if (i !== catPath.length - 1) throw new Error("Trapped sentinel must be terminal");
      writer.write(7, 3);
      continue;
    }
    const dir = stepToCatDir(cols, prev, cur);
    writer.write(dir + 1, 3);
  }
  return writer.finish();
}

export function decodeCatMoves(
  encoded: string,
  rows: number,
  cols: number,
  startCat: number,
): (number | null)[] {
  const path: (number | null)[] = [startCat];
  if (!encoded) return path;
  if (startCat < 0 || startCat >= rows * cols) throw new Error("Invalid cat start");

  const reader = new BitReader(encoded);
  let current: number | null = startCat;
  let trapped = false;
  while (reader.remaining() >= 3) {
    const code = reader.read(3);
    if (code === 0) {
      reader.assertZeroPadding();
      return path;
    }
    if (trapped) throw new Error("Cat moves after trapped sentinel");
    if (code === 7) {
      path.push(null);
      current = null;
      trapped = true;
      continue;
    }
    if (code > 6 || current === null) throw new Error(`Invalid cat direction code: ${code}`);
    const next = applyCatDir(rows, cols, current, code - 1);
    if (next < 0) throw new Error(`Cat direction out of bounds at step ${path.length - 1}`);
    path.push(next);
    current = next;
  }
  if (trapped) {
    reader.assertZeroPadding();
    return path;
  }
  if (reader.remaining() !== 0) throw new Error("Truncated cat direction");
  return path;
}
