import { describe, expect, it } from "vite-plus/test";
import {
  buildSearchUrl,
  hasAnySearchParam,
  parseBase64UrlParam,
  parseOptionalNonNegInt,
  parseUrlNonNegInt,
  searchParamsEqual,
} from "./searchParams";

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

  it("strips existing query on relative fallback href", () => {
    expect(buildSearchUrl("/Mine-Sweeper?p=beginner&s=1", { p: "expert" }, ["p", "s"])).toBe(
      "/Mine-Sweeper?p=expert",
    );
  });
});

describe("hasAnySearchParam & searchParamsEqual & parseBase64UrlParam", () => {
  it("checks presence and equality across declared keys", () => {
    const keys = ["a", "b", "t"] as const;
    expect(hasAnySearchParam({}, keys)).toBe(false);
    expect(hasAnySearchParam({ t: 0 }, keys)).toBe(true);
    expect(searchParamsEqual({ a: 1, t: 2 }, { a: 1, t: 2 }, keys)).toBe(true);
    expect(searchParamsEqual({ a: 1, t: 2 }, { a: 1, t: 3 }, keys)).toBe(false);
  });

  it("parses valid base64url strings and rejects invalid ones", () => {
    expect(parseBase64UrlParam("abc_123-XYZ", "search.g")).toBe("abc_123-XYZ");
    expect(() => parseBase64UrlParam("bad!char", "search.g")).toThrow();
    expect(() => parseBase64UrlParam(123, "search.g")).toThrow();
  });
});
