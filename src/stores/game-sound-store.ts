import { create } from "zustand";
import { persist } from "zustand/middleware";

/** localStorage key; also cleared by the test setup's store reset. */
export const GAME_SOUND_STORAGE_KEY = "family-hub-game-sound";

interface GameSoundState {
  /** Per device: the wall can be muted while a phone plays with sound. */
  muted: boolean;
  toggle: () => void;
}

/** Whether the games make sound on this device (on until someone mutes it). */
export const useGameSoundStore = create<GameSoundState>()(
  persist(
    (set) => ({
      muted: false,
      toggle: () => set((state) => ({ muted: !state.muted })),
    }),
    {
      name: GAME_SOUND_STORAGE_KEY,
      partialize: (state) => ({ muted: state.muted }),
    },
  ),
);
