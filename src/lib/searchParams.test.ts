import { describe, expect, it } from "vite-plus/test";
import { buildSearchUrl, parseOptionalNonNegInt, parseUrlNonNegInt } from "./searchParams";

describe("parseOptionalNonNegInt", () => {
  it("rejects empty, whitespace-only, negative, and non-integer values", () => {
    expect(parseOptionalNonNegInt(undefined)).toBeUndefined();
    expect(parseOptionalNonNegInt(null)).toBeUndefined();
    expect(parseOptionalNonNegInt("")).toBeUndefined();
    expect(parseOptionalNonNegInt("   ")).toBeUndefined();
    expect(parseOptionalNonNegInt("\t\n")).toBeUndefined();
    expect(parseOptionalNonNegInt("-1")).toBeUndefined();
    expect(parseOptionalNonNegInt("1.5")).toBeUndefined();
    expect(parseOptionalNonNegInt("abc")).toBeUndefined();
  });

  it("parses valid non-negative integers and normalizes -0 to +0", () => {
    expect(parseOptionalNonNegInt(0)).toBe(0);
    expect(parseOptionalNonNegInt(-0)).toBe(0);
    expect(parseOptionalNonNegInt("0")).toBe(0);
    expect(parseOptionalNonNegInt("-0")).toBe(0);
    expect(parseOptionalNonNegInt(" 42 ")).toBe(42);
  });
});

describe("parseUrlNonNegInt", () => {
  it("parses valid non-negative integers and throws ParseError on invalid inputs", () => {
    expect(parseUrlNonNegInt(0, "search.r")).toBe(0);
    expect(parseUrlNonNegInt(" 42 ", "search.r")).toBe(42);
    expect(() => parseUrlNonNegInt("", "search.r")).toThrow();
    expect(() => parseUrlNonNegInt("abc", "search.r")).toThrow();
    expect(() => parseUrlNonNegInt("-1", "search.r")).toThrow();
    expect(() => parseUrlNonNegInt("1.5", "search.r")).toThrow();
    expect(() => parseUrlNonNegInt(null, "search.r")).toThrow();
    expect(() => parseUrlNonNegInt(undefined, "search.r")).toThrow();
  });
});

describe("buildSearchUrl", () => {
  it("replaces only known game query keys while preserving unrelated params", () => {
    const out = buildSearchUrl(
      "https://example.com/Chat-Noir?d=easy&s=1&t=2&utm_source=test",
      { d: "hard", s: 99, t: undefined },
      ["d", "s", "r", "c", "m", "t"],
    );
    expect(out).toBe("https://example.com/Chat-Noir?utm_source=test&d=hard&s=99");
  });
});
