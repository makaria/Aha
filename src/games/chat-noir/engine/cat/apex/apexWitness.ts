import type { BoardTopology } from "../field2cut";

export interface WitnessTable {
  /** 0 = border, 1..3 = proven forced escape tier, 99 = unproven */
  readonly tier: Uint8Array;
  /** Bitmask of all cells used in the winning escape tree (excluding cat's current cell if needed) */
  readonly mask: bigint[];
}

const bitTableCache = new Map<number, bigint[]>();
const witnessScratchCache = new Map<number, WitnessScratch>();

export interface WitnessScratch {
  readonly tier: Uint8Array;
  readonly mask: bigint[];
  readonly cands: Int32Array;
}

function getBitTable(size: number): bigint[] {
  let bits = bitTableCache.get(size);
  if (!bits) {
    bits = Array.from({ length: size }, (_, i) => 1n << BigInt(i));
    bitTableCache.set(size, bits);
  }
  return bits;
}

/** Reusable per-size scratch for allocation-free repeated witness computation. */
export function getWitnessScratch(size: number): WitnessScratch {
  let scratch = witnessScratchCache.get(size);
  if (!scratch) {
    scratch = {
      tier: new Uint8Array(size),
      mask: Array.from({ length: size }, () => 0n),
      cands: new Int32Array(6),
    };
    witnessScratchCache.set(size, scratch);
  }
  return scratch;
}

/**
 * Computes exact vertex-disjoint escape witnesses up to Tier 3 into reusable scratch buffers.
 * The returned table aliases `scratch`, so callers must consume it before the next call.
 */
export function computeDisjointWitnessesInto(
  topo: BoardTopology,
  blocked: Uint8Array,
  scratch: WitnessScratch,
): WitnessTable {
  const { size, neighbors, neighborCount, isBorder } = topo;
  const tier = scratch.tier;
  const mask = scratch.mask;
  const cands = scratch.cands;
  const bitOf = getBitTable(size);

  tier.fill(99);
  mask.fill(0n);

  for (let i = 0; i < size; i++) {
    if (blocked[i] === 0 && isBorder[i] === 1) {
      tier[i] = 0;
      mask[i] = bitOf[i];
    }
  }

  // Tier 1 (fork of 2 open border cells), Tier 2 (disjoint Tier <= 1), Tier 3 (disjoint Tier <= 2)
  for (let targetTier = 1; targetTier <= 3; targetTier++) {
    const maxChildTier = targetTier - 1;
    for (let u = 0; u < size; u++) {
      if (blocked[u] !== 0 || tier[u] < 99) continue;

      const base = u * 6;
      const cnt = neighborCount[u];
      let candCount = 0;

      // Collect candidates (<= 6) in ascending tier order to produce the smallest witness mask.
      for (let k = 0; k < cnt; k++) {
        const nb = neighbors[base + k];
        if (blocked[nb] !== 0 || tier[nb] > maxChildTier) continue;
        const nbTier = tier[nb];
        let pos = candCount;
        while (pos > 0 && nbTier < tier[cands[pos - 1]]) {
          cands[pos] = cands[pos - 1];
          pos--;
        }
        cands[pos] = nb;
        candCount++;
      }
      if (candCount < 2) continue;

      const uBit = bitOf[u];
      let combined = 0n;
      for (let i = 0; i < candCount && combined === 0n; i++) {
        const mi = mask[cands[i]];
        if ((mi & uBit) !== 0n) continue;
        for (let j = i + 1; j < candCount; j++) {
          const mj = mask[cands[j]];
          if ((mj & uBit) !== 0n) continue;
          if ((mi & mj) === 0n) {
            combined = uBit | mi | mj;
            break;
          }
        }
      }
      if (combined !== 0n) {
        tier[u] = targetTier;
        mask[u] = combined;
      }
    }
  }

  return { tier, mask };
}

/**
 * Computes exact vertex-disjoint escape witnesses up to Tier 3.
 * Works on any board/ROI with size <= 324 (uses JS BigInt bitmasks for O(1) disjointness checks).
 */
export function computeDisjointWitnesses(topo: BoardTopology, blocked: Uint8Array): WitnessTable {
  return computeDisjointWitnessesInto(topo, blocked, {
    tier: new Uint8Array(topo.size),
    mask: Array.from({ length: topo.size }, () => 0n),
    cands: new Int32Array(6),
  });
}

const CHUNK_BITS = 32;
const CHUNK_MASK = (1n << BigInt(CHUNK_BITS)) - 1n;

/** Extract cell indices from a BigInt witness bitmask (excluding excludeCell). */
export function maskToCells(mask: bigint, size: number, excludeCell = -1): number[] {
  const cells: number[] = [];
  let m = mask;
  let base = 0;
  while (m !== 0n && base < size) {
    const chunk = Number(m & CHUNK_MASK);
    if (chunk !== 0) {
      for (let b = 0; b < CHUNK_BITS; b++) {
        if ((chunk & (1 << b)) === 0) continue;
        const cell = base + b;
        if (cell >= size) break;
        if (cell !== excludeCell) cells.push(cell);
      }
    }
    m >>= BigInt(CHUNK_BITS);
    base += CHUNK_BITS;
  }
  return cells;
}
