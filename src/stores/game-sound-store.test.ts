import { beforeEach, describe, expect, it } from "vitest";
import { GAME_SOUND_STORAGE_KEY, useGameSoundStore } from "./game-sound-store";

beforeEach(() => {
  localStorage.clear();
  useGameSoundStore.setState({ muted: false });
});

describe("useGameSoundStore", () => {
  it("starts with sound on and remembers a mute on this device", () => {
    expect(useGameSoundStore.getState().muted).toBe(false);
    useGameSoundStore.getState().toggle();
    expect(useGameSoundStore.getState().muted).toBe(true);
    expect(localStorage.getItem(GAME_SOUND_STORAGE_KEY)).toContain(
      '"muted":true',
    );
    useGameSoundStore.getState().toggle();
    expect(useGameSoundStore.getState().muted).toBe(false);
  });
});
