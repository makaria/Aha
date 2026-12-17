import { describe, expect, it } from "vite-plus/test";
import {
  ParseError,
  parseArray,
  parseBoolean,
  parseEnum,
  parseIntegerInRange,
  parseNonNegInt,
  parseOptional,
  parseRecord,
  parseWithDefault,
  tryParse,
} from "./parse";
import {
  dismissRestoreIssues,
  getRestoreIssues,
  reportRestoreIssue,
  resetRestoreIssuesForTests,
} from "./restoreNotice";

describe("parse-don't-validate primitives", () => {
  it("returns typed values or throws ParseError without coercing", () => {
    expect(parseBoolean(true, "x")).toBe(true);
    expect(() => parseBoolean("true", "x")).toThrow(ParseError);
    expect(parseIntegerInRange(5, 0, 10, "x")).toBe(5);
    expect(() => parseIntegerInRange(5.5, 0, 10, "x")).toThrow(ParseError);
    expect(() => parseIntegerInRange(11, 0, 10, "x")).toThrow(ParseError);
    expect(() => parseIntegerInRange("5", 0, 10, "x")).toThrow(ParseError);
    expect(parseNonNegInt(0, "x")).toBe(0);
    expect(() => parseNonNegInt(-1, "x")).toThrow(ParseError);
    expect(parseEnum("a", ["a", "b"] as const, "x")).toBe("a");
    expect(() => parseEnum("c", ["a", "b"] as const, "x")).toThrow(ParseError);
    expect(parseRecord({ a: 1 }, "x")).toEqual({ a: 1 });
    expect(() => parseRecord(null, "x")).toThrow(ParseError);
    expect(() => parseRecord([], "x")).toThrow(ParseError);
    expect(parseArray([1, 2], parseNonNegInt, "x")).toEqual([1, 2]);
    expect(() => parseArray([1, -2], parseNonNegInt, "x")).toThrow(ParseError);
    expect(parseOptional(undefined, parseNonNegInt, "x")).toBeUndefined();
    expect(parseOptional(3, parseNonNegInt, "x")).toBe(3);
    expect(parseWithDefault(undefined, parseBoolean, true, "x")).toBe(true);
    expect(() => parseWithDefault("no", parseBoolean, true, "x")).toThrow(ParseError);
  });

  it("wraps parse outcomes with tryParse", () => {
    expect(tryParse(5, (v) => parseNonNegInt(v, "x"))).toEqual({ ok: true, value: 5 });
    const failed = tryParse(-1, (v) => parseNonNegInt(v, "x"));
    expect(failed.ok).toBe(false);
  });

  it("reports and dismisses restore issues", () => {
    resetRestoreIssuesForTests();
    expect(getRestoreIssues()).toEqual([]);
    reportRestoreIssue("config");
    reportRestoreIssue("config");
    reportRestoreIssue("history");
    expect(getRestoreIssues().map((i) => i.source)).toEqual(["config", "history"]);
    dismissRestoreIssues();
    expect(getRestoreIssues()).toEqual([]);
  });
});
