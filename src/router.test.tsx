import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";
import { formatRouteError, getBareRouteHref, RouteErrorFallback } from "./router";

describe("formatRouteError", () => {
  it("formats an Error with message and stack", () => {
    const err = new Error("Failed to fetch module");
    err.stack = "Error: Failed to fetch module\n    at load (app.js:12:3)";

    expect(formatRouteError(err)).toEqual({
      message: "Failed to fetch module",
      stack: "Error: Failed to fetch module\n    at load (app.js:12:3)",
    });
  });

  it("prefixes non-Error Error subclasses with their name and appends componentStack", () => {
    const err = new TypeError("Cannot read properties of undefined");
    err.stack = "TypeError: Cannot read properties of undefined\n    at Game (Game.tsx:5:1)";

    expect(formatRouteError(err, "\n    at Game\n    at RouteErrorBoundary")).toEqual({
      message: "TypeError: Cannot read properties of undefined",
      stack:
        "TypeError: Cannot read properties of undefined\n    at Game (Game.tsx:5:1)\n\nComponent stack:\nat Game\n    at RouteErrorBoundary",
    });
  });

  it("handles an Error with undefined stack", () => {
    const err = new Error("Offline");
    err.stack = undefined;

    expect(formatRouteError(err)).toEqual({
      message: "Offline",
      stack: null,
    });
  });

  it("handles string, object, and nullish errors", () => {
    expect(formatRouteError("Network timeout")).toEqual({
      message: "Network timeout",
      stack: null,
    });
    expect(formatRouteError({ code: 503 })).toEqual({
      message: '{\n  "code": 503\n}',
      stack: null,
    });
    expect(formatRouteError(null)).toEqual({
      message: "Unknown error",
      stack: null,
    });
    expect(formatRouteError(undefined)).toEqual({
      message: "Unknown error",
      stack: null,
    });
  });
});

describe("RouteErrorFallback", () => {
  it("renders error message and stack inside <pre><code>", () => {
    const err = new Error("Chunk load failed");
    err.stack = "Error: Chunk load failed\n    at lazy (router.tsx:57:10)";

    const html = renderToStaticMarkup(
      <RouteErrorFallback
        error={err}
        info={{ componentStack: "    at ChatNoir\n    at CatchBoundary" }}
        reset={() => {}}
      />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Unable to load this game right now (you may be offline).");
    expect(html).toContain("Chunk load failed");
    expect(html).toMatch(/<pre[^>]*><code>Error: Chunk load failed/);
    expect(html).toContain("Component stack:\nat ChatNoir");
    expect(html).toContain("Retry");
  });

  it("omits <pre> when there is no stack", () => {
    const html = renderToStaticMarkup(
      <RouteErrorFallback error="Plain string error" reset={() => {}} />,
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain("Plain string error");
    expect(html).not.toContain("<pre");
    expect(html).toContain("Retry");
    expect(html).not.toContain("Start fresh");
  });

  it("renders Start fresh alongside Retry when window.location has query params", () => {
    vi.stubGlobal("window", { location: { pathname: "/Chat-Noir", search: "?r=999" } });
    try {
      const html = renderToStaticMarkup(
        <RouteErrorFallback error={new Error("Bad URL")} reset={() => {}} />,
      );
      expect(html).toContain("Start fresh");
      expect(html).toContain("Retry");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("getBareRouteHref", () => {
  it("returns null when search is empty or location is unavailable, and pathname when search is present", () => {
    expect(getBareRouteHref()).toBeNull();
    expect(getBareRouteHref({ pathname: "/Chat-Noir", search: "" })).toBeNull();
    expect(getBareRouteHref({ pathname: "/Chat-Noir", search: "?r=999" })).toBe("/Chat-Noir");
    expect(getBareRouteHref({ pathname: "", search: "?r=999" })).toBe("/");
  });
});
