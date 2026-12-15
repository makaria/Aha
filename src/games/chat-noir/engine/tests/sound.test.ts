import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { playBlockSound, playMeowSound, playWinSound, preloadChatNoirSounds } from "../sound";

function createFakeAudioParam() {
  return {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function installFakeWebAudio() {
  const oscCalls: Array<{ type: string; started: boolean; stopped: boolean }> = [];
  const bufferSourceCalls: Array<{ buffer: unknown; started: boolean; gain: number }> = [];
  const audioCtor = vi.fn();

  class FakeAudioContext {
    currentTime = 0;
    state = "running";
    destination = {};
    resume = vi.fn(async () => {});

    decodeAudioData = vi.fn(async (buf: ArrayBuffer) => ({
      duration: 0.5,
      byteLength: buf.byteLength,
    }));

    createOscillator() {
      const rec = { type: "sine", started: false, stopped: false };
      oscCalls.push(rec);
      return {
        get type() {
          return rec.type;
        },
        set type(v: string) {
          rec.type = v;
        },
        frequency: createFakeAudioParam(),
        connect: vi.fn(),
        start: vi.fn(() => {
          rec.started = true;
        }),
        stop: vi.fn(() => {
          rec.stopped = true;
        }),
      };
    }

    createBufferSource() {
      const rec = { buffer: null as unknown, started: false, gain: 0 };
      bufferSourceCalls.push(rec);
      return {
        get buffer() {
          return rec.buffer;
        },
        set buffer(v: unknown) {
          rec.buffer = v;
        },
        connect: vi.fn((node: { _gainValue?: number }) => {
          if (typeof node._gainValue === "number") rec.gain = node._gainValue;
        }),
        start: vi.fn(() => {
          rec.started = true;
        }),
      };
    }

    createGain() {
      const node = {
        _gainValue: 1,
        gain: {
          setValueAtTime: vi.fn((v: number) => {
            node._gainValue = v;
          }),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
      };
      return node;
    }
  }

  vi.stubGlobal("window", { AudioContext: FakeAudioContext });
  vi.stubGlobal("Audio", audioCtor);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({
      ok: true,
      status: 200,
      arrayBuffer: async () => new Uint8Array([1, 2, 3, 4]).buffer,
    })),
  );

  return { oscCalls, bufferSourceCalls, audioCtor };
}

describe("chat-noir sound", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("plays block, win, and meow MP3 via Web Audio without HTMLAudioElement", async () => {
    const { oscCalls, bufferSourceCalls, audioCtor } = installFakeWebAudio();

    preloadChatNoirSounds();
    playBlockSound();
    playWinSound();
    playMeowSound();
    await vi.waitFor(() => {
      expect(bufferSourceCalls).toHaveLength(1);
    });
    // Second call uses synchronous cached AudioBuffer path
    playMeowSound();

    expect(oscCalls).toHaveLength(4);
    expect(oscCalls.every((o) => o.started && o.stopped)).toBe(true);
    expect(bufferSourceCalls).toHaveLength(2);
    expect(bufferSourceCalls.every((s) => s.started && s.buffer !== null)).toBe(true);
    expect(audioCtor).not.toHaveBeenCalled();
  });
});
