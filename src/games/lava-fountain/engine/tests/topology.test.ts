import { describe, expect, it } from "vite-plus/test";
import { forEachAffectedIndex, getAffectedIndices, getCachedNeighborTable } from "../index";
import type { TotemBoardConfig } from "../types";

describe("Lava Fountain topology", () => {
  it("computes cross, diagonal, burst, and toroidal wrap neighbors", () => {
    expect(getAffectedIndices(0, { rows: 5, cols: 5, topology: "cross", wrap: false })).toEqual([
      0, 5, 1,
    ]);
    expect(getAffectedIndices(0, { rows: 5, cols: 5, topology: "cross", wrap: true })).toEqual([
      0, 20, 5, 4, 1,
    ]);
    expect(getAffectedIndices(6, { rows: 5, cols: 5, topology: "diagonal", wrap: false })).toEqual([
      6, 0, 2, 10, 12,
    ]);
    expect(
      getAffectedIndices(6, { rows: 5, cols: 5, topology: "burst", wrap: false }),
    ).toHaveLength(9);

    // Zero-alloc forEachAffectedIndex & cached neighbor table match getAffectedIndices on wrap 2x2
    const cfg2x2: TotemBoardConfig = { rows: 2, cols: 2, topology: "burst", wrap: true };
    const visited: number[] = [];
    forEachAffectedIndex(0, cfg2x2, (ni) => visited.push(ni));
    expect(visited).toEqual(getAffectedIndices(0, cfg2x2));
    expect(getCachedNeighborTable(cfg2x2)[0]).toEqual(getAffectedIndices(0, cfg2x2));

    // Programmatic thin wrap board > 32 cells must not collide modulo 32
    const cfg2x32: TotemBoardConfig = { rows: 2, cols: 32, topology: "cross", wrap: true };
    const visited32: number[] = [];
    forEachAffectedIndex(0, cfg2x32, (ni) => visited32.push(ni));
    expect(visited32).toEqual(getAffectedIndices(0, cfg2x32));
    expect(visited32).toContain(32);
  });
});
