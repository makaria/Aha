import { describe, expect, it } from "vite-plus/test";
import { combinations, permutations, sample, shuffle } from "./random";

describe("random helpers", () => {
  it("shuffles without mutating the input array", () => {
    const input = [1, 2, 3, 4, 5];
    const result = shuffle(input, 3, () => 0);
    expect(input).toEqual([1, 2, 3, 4, 5]);
    expect(result).toHaveLength(3);
    expect(new Set(result).size).toBe(3);
  });

  it("samples an element or undefined on empty input", () => {
    expect(sample([])).toBeUndefined();
    expect(sample(["a", "b", "c"], () => 0.5)).toBe("b");
  });

  it("generates combinations", () => {
    expect(combinations([1, 2, 3, 4], 2)).toEqual([
      [1, 2],
      [1, 3],
      [1, 4],
      [2, 3],
      [2, 4],
      [3, 4],
    ]);
  });

  it("generates permutations", () => {
    expect(permutations([1, 2, 3], 2)).toEqual([
      [1, 2],
      [1, 3],
      [2, 1],
      [2, 3],
      [3, 1],
      [3, 2],
    ]);
  });
});
