import type { GameUiPreferences } from "./gameUiPrefs.types";

/**
 * Parse-don't-validate primitives.
 *
 * Every parser takes `unknown` and either returns a value whose type guarantees the invariant,
 * or throws `ParseError`. Parsers never coerce, clamp, or otherwise guess on malformed input.
 */
export class ParseError extends Error {
  constructor(
    readonly path: string,
    readonly detail: string,
  ) {
    super(path ? `${path}: ${detail}` : detail);
    this.name = "ParseError";
  }
}

export type Parser<T> = (value: unknown, path: string) => T;

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: ParseError };

export function toParseError(error: unknown, path = ""): ParseError {
  if (error instanceof ParseError) return error;
  return new ParseError(path, error instanceof Error ? error.message : String(error));
}

export function tryParse<T>(raw: unknown, parser: (raw: unknown) => T): ParseResult<T> {
  try {
    return { ok: true, value: parser(raw) };
  } catch (error) {
    return { ok: false, error: toParseError(error) };
  }
}

export function parseRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new ParseError(path, "expected an object");
  }
  return value as Record<string, unknown>;
}

export function parseString(value: unknown, path: string): string {
  if (typeof value !== "string") throw new ParseError(path, "expected a string");
  return value;
}

export function parseNonEmptyString(value: unknown, path: string): string {
  const str = parseString(value, path);
  if (str.length === 0) throw new ParseError(path, "expected a non-empty string");
  return str;
}

export function parseBoolean(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") throw new ParseError(path, "expected a boolean");
  return value;
}

export function parseFiniteNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ParseError(path, "expected a finite number");
  }
  return value;
}

export function parseIntegerInRange(
  value: unknown,
  min: number,
  max: number,
  path: string,
): number {
  if (typeof value !== "number" || !Number.isInteger(value)) {
    throw new ParseError(path, `expected an integer in [${min}, ${max}]`);
  }
  if (value < min || value > max) {
    throw new ParseError(path, `expected an integer in [${min}, ${max}]`);
  }
  return value;
}

export function parseNonNegInt(value: unknown, path: string): number {
  return parseIntegerInRange(value, 0, Number.MAX_SAFE_INTEGER, path);
}

export function parseEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
): T {
  if (typeof value === "string" && (allowed as readonly string[]).includes(value)) {
    return value as T;
  }
  throw new ParseError(path, `expected one of ${allowed.join(", ")}`);
}

export function parseArray<T>(
  value: unknown,
  itemParser: (item: unknown, path: string) => T,
  path: string,
): T[] {
  if (!Array.isArray(value)) throw new ParseError(path, "expected an array");
  return value.map((item, index) => itemParser(item, `${path}[${index}]`));
}

export function parseOptional<T>(
  value: unknown,
  parser: (value: unknown, path: string) => T,
  path: string,
): T | undefined {
  return value === undefined ? undefined : parser(value, path);
}

/** Missing (undefined) fields take the fallback; present fields must parse strictly. */
export function parseWithDefault<T>(
  value: unknown,
  parser: (value: unknown, path: string) => T,
  fallback: T,
  path: string,
): T {
  return value === undefined ? fallback : parser(value, path);
}

/** Parses every shared UI-preference boolean strictly. */
export function parseUiPrefs(
  source: Record<string, unknown>,
  defaults: GameUiPreferences,
  path: string,
): GameUiPreferences {
  return {
    showDailyButton: parseWithDefault(
      source.showDailyButton,
      parseBoolean,
      defaults.showDailyButton,
      `${path}.showDailyButton`,
    ),
    showActionBar: parseWithDefault(
      source.showActionBar,
      parseBoolean,
      defaults.showActionBar,
      `${path}.showActionBar`,
    ),
    showHintButton: parseWithDefault(
      source.showHintButton,
      parseBoolean,
      defaults.showHintButton,
      `${path}.showHintButton`,
    ),
    showReplayBar: parseWithDefault(
      source.showReplayBar,
      parseBoolean,
      defaults.showReplayBar,
      `${path}.showReplayBar`,
    ),
    showGameOverBanner: parseWithDefault(
      source.showGameOverBanner,
      parseBoolean,
      defaults.showGameOverBanner,
      `${path}.showGameOverBanner`,
    ),
    keyboardShortcuts: parseWithDefault(
      source.keyboardShortcuts,
      parseBoolean,
      defaults.keyboardShortcuts,
      `${path}.keyboardShortcuts`,
    ),
  };
}
