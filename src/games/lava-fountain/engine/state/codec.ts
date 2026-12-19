import { BitReader, BitWriter } from "@/lib/bitPack";

/** Adaptive cell width, clamped to >= 6 so Base64url padding can never form a phantom index. */
export function lavaBitsPerCell(totalCells: number): number {
  return Math.max(6, Math.ceil(Math.log2(Math.max(2, totalCells))));
}

/** Bit-packs a 0/1 board (1 bit per cell) into padding-free Base64url. */
export function encodeBoardBits(board: readonly number[]): string {
  const writer = new BitWriter();
  for (let i = 0; i < board.length; i++) {
    writer.write(board[i] === 1 ? 1 : 0, 1);
  }
  return writer.finish();
}

export function decodeBoardBits(encoded: string, totalCells: number): number[] | null {
  if (!encoded) return null;
  if (encoded.length !== Math.ceil(totalCells / 6)) return null;
  try {
    const reader = new BitReader(encoded);
    const board: number[] = Array.from({ length: totalCells }, () => 0);
    for (let i = 0; i < totalCells; i++) {
      const bit = reader.read(1);
      if (bit < 0) return null;
      board[i] = bit;
    }
    reader.assertZeroPadding();
    return board;
  } catch {
    return null;
  }
}

/** Bit-packs ordered move cell indices with adaptive per-cell width. */
export function encodeMoveIndices(indices: readonly number[], totalCells: number): string {
  if (indices.length === 0) return "";
  const b = lavaBitsPerCell(totalCells);
  const writer = new BitWriter();
  for (const idx of indices) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= totalCells) {
      throw new Error(`Invalid move index: ${idx}`);
    }
    writer.write(idx, b);
  }
  return writer.finish();
}

export function decodeMoveIndices(encoded: string, totalCells: number): number[] | null {
  if (!encoded) return [];
  try {
    const b = lavaBitsPerCell(totalCells);
    const reader = new BitReader(encoded);
    const moves: number[] = [];
    while (reader.remaining() >= b) {
      const idx = reader.read(b);
      if (idx < 0 || idx >= totalCells) return null;
      moves.push(idx);
    }
    reader.assertZeroPadding();
    return moves;
  } catch {
    return null;
  }
}
