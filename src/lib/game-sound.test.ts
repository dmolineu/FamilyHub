import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameSoundStore } from "@/stores/game-sound-store";
import { playSound, resetGameSound } from "./game-sound";

/** Just enough of Web Audio to see what was played. */
class FakeAudioContext {
  static made = 0;
  static started: string[] = [];
  state = "running";
  currentTime = 0;
  destination = {};
  resume = vi.fn(async () => {
    this.state = "running";
  });
  constructor() {
    FakeAudioContext.made++;
  }
  createOscillator() {
    const param = () => ({
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
    });
    const osc = {
      type: "sine",
      frequency: param(),
      connect: vi.fn(),
      start: vi.fn(() => FakeAudioContext.started.push(osc.type)),
      stop: vi.fn(),
    };
    return osc;
  }
  createGain() {
    return {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
        linearRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
  }
}

describe("playSound", () => {
  beforeEach(() => {
    resetGameSound();
    FakeAudioContext.made = 0;
    FakeAudioContext.started = [];
    useGameSoundStore.setState({ muted: false });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("does nothing, quietly, where the browser has no Web Audio", () => {
    vi.stubGlobal("AudioContext", undefined);
    expect(() => playSound("pop")).not.toThrow();
  });

  it("plays a short tone through one shared audio context", () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    playSound("pop");
    playSound("slice");
    expect(FakeAudioContext.made).toBe(1);
    expect(FakeAudioContext.started.length).toBeGreaterThanOrEqual(2);
  });

  it("stays silent when muted", () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    useGameSoundStore.setState({ muted: true });
    playSound("bomb");
    expect(FakeAudioContext.started).toEqual([]);
  });

  it("plays the same sound at most once in a few milliseconds", () => {
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.spyOn(performance, "now").mockReturnValue(1000);
    playSound("brick");
    playSound("brick");
    expect(FakeAudioContext.started).toHaveLength(1);
  });
});
