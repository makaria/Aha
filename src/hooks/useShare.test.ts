import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { parseSharePayload, shareContent } from "./useShare";

describe("useShare / Web Share API helper", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps trailing HTTP(S) URL inline in text payloads, shares bare links as url, and omits file:// URLs from native shareData", () => {
    const httpParsed = parseSharePayload(
      "Cleared in 10.00s\nhttps://aha.example/Mine-Sweeper?g=abc",
    );
    expect(httpParsed.shareData).toEqual({
      text: "Cleared in 10.00s\nhttps://aha.example/Mine-Sweeper?g=abc",
    });
    expect(httpParsed.clipboardText).toBe(
      "Cleared in 10.00s\nhttps://aha.example/Mine-Sweeper?g=abc",
    );

    const linkParsed = parseSharePayload("https://aha.example/Mine-Sweeper?g=abc");
    expect(linkParsed.shareData).toEqual({
      url: "https://aha.example/Mine-Sweeper?g=abc",
    });
    expect(linkParsed.clipboardText).toBe("https://aha.example/Mine-Sweeper?g=abc");

    const fileParsed = parseSharePayload({
      title: "Mine Sweeper",
      text: "Cleared in 10.00s",
      url: "file:///offline/mine-sweeper.html?g=abc",
    });
    expect(fileParsed.shareData).toEqual({
      title: "Mine Sweeper",
      text: "Cleared in 10.00s",
    });
    expect(fileParsed.clipboardText).toBe(
      "Cleared in 10.00s\nfile:///offline/mine-sweeper.html?g=abc",
    );
  });

  it("uses navigator.share when preferNativeShare is true and returns 'shared'", async () => {
    const shareSpy = vi.fn().mockResolvedValue(undefined);
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      share: shareSpy,
      canShare: () => true,
      clipboard: { writeText: writeTextSpy },
    });

    const outcome = await shareContent(
      { title: "Mine Sweeper", text: "Summary", url: "https://aha.example/Mine-Sweeper?g=1" },
      true,
    );
    expect(outcome).toBe("shared");
    expect(shareSpy).toHaveBeenCalledTimes(1);
    expect(writeTextSpy).not.toHaveBeenCalled();
  });

  it("returns 'aborted' without falling back to clipboard when user cancels native share", async () => {
    const abortErr = Object.assign(new Error("Canceled"), { name: "AbortError" });
    const shareSpy = vi.fn().mockRejectedValue(abortErr);
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      share: shareSpy,
      clipboard: { writeText: writeTextSpy },
    });

    const outcome = await shareContent("Summary\nhttps://aha.example/Mine-Sweeper?g=1", true);
    expect(outcome).toBe("aborted");
    expect(writeTextSpy).not.toHaveBeenCalled();
  });

  it("falls back to clipboard when navigator.share is unavailable or rejects with non-AbortError", async () => {
    const shareSpy = vi.fn().mockRejectedValue(new Error("Share failed"));
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", {
      share: shareSpy,
      clipboard: { writeText: writeTextSpy },
    });

    const outcome1 = await shareContent("Summary\nhttps://aha.example/Mine-Sweeper?g=1", true);
    expect(outcome1).toBe("copied");
    expect(writeTextSpy).toHaveBeenCalledWith("Summary\nhttps://aha.example/Mine-Sweeper?g=1");

    vi.stubGlobal("navigator", {
      clipboard: { writeText: writeTextSpy },
    });
    const outcome2 = await shareContent("Direct copy", false);
    expect(outcome2).toBe("copied");
    expect(writeTextSpy).toHaveBeenCalledWith("Direct copy");
  });
});
