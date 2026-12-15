import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  FIRE_GAIN,
  TRIUMPH_GAIN,
  WATER_GAIN,
  playShamanTriumphSound,
  playTotemToggleSound,
  preloadLavaSounds,
} from "../sound";

function installFakeWebAudio() {
  const bufferSourceCalls: Array<{ buffer: unknown; started: boolean; gain: number }> = [];
  const audioCtor = vi.fn();

  class FakeAudioContext {
    currentTime = 0;
    state = "running";
    destination = {};
    resume = vi.fn(async () => {});

    decodeAudioData = vi.fn(async (buf: ArrayBuffer) => ({
      duration: 0.2,
      byteLength: buf.byteLength,
    }));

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

  return { bufferSourceCalls, audioCtor };
}

describe("lava-fountain sound", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("plays water, fire, and triumph clips via Web Audio with balanced gains and no HTMLAudioElement", async () => {
    const { bufferSourceCalls, audioCtor } = installFakeWebAudio();

    preloadLavaSounds();
    playTotemToggleSound(true, false);
    playShamanTriumphSound(false);
    expect(bufferSourceCalls).toHaveLength(0);

    playTotemToggleSound(true, true);
    playTotemToggleSound(false, true);
    playShamanTriumphSound(true);

    await vi.waitFor(() => {
      expect(bufferSourceCalls).toHaveLength(3);
    });

    expect(bufferSourceCalls.every((s) => s.started && s.buffer !== null)).toBe(true);
    expect(bufferSourceCalls[0].gain).toBeCloseTo(WATER_GAIN, 5);
    expect(bufferSourceCalls[1].gain).toBeCloseTo(FIRE_GAIN, 5);
    expect(bufferSourceCalls[2].gain).toBeCloseTo(TRIUMPH_GAIN, 5);
    expect(WATER_GAIN).toBeLessThan(FIRE_GAIN);
    expect(audioCtor).not.toHaveBeenCalled();
  });
});
