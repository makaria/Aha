import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { playBlockSound, playMeowSound, playWinSound } from "../sound";

function createFakeAudioParam() {
  return {
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

function installFakeAudio() {
  const oscCalls: Array<{ type: string; started: boolean; stopped: boolean }> = [];
  const audioInstances: Array<{
    src: string;
    currentTime: number;
    play: ReturnType<typeof vi.fn>;
  }> = [];

  class FakeAudioContext {
    currentTime = 0;
    state = "running";
    destination = {};
    resume = vi.fn(async () => {});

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

    createGain() {
      return { gain: createFakeAudioParam(), connect: vi.fn() };
    }
  }

  class FakeAudio {
    src: string;
    currentTime = 0.5;
    play = vi.fn(async () => {});
    constructor(src = "") {
      this.src = src;
      audioInstances.push(this);
    }
  }

  vi.stubGlobal("window", { AudioContext: FakeAudioContext });
  vi.stubGlobal("Audio", FakeAudio);
  return { oscCalls, audioInstances };
}

describe("chat-noir sound", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("plays block, win, and cached meow MP3 cleanly", () => {
    const { oscCalls, audioInstances } = installFakeAudio();

    playBlockSound();
    playWinSound();
    playMeowSound();
    playMeowSound();

    expect(oscCalls.length).toBe(4);
    expect(oscCalls.every((o) => o.started && o.stopped)).toBe(true);

    expect(audioInstances).toHaveLength(1);
    expect(audioInstances[0].src).toBeTruthy();
    expect(audioInstances[0].currentTime).toBe(0);
    expect(audioInstances[0].play).toHaveBeenCalledTimes(2);
  });
});
