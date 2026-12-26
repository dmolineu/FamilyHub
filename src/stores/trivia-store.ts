import { create } from "zustand";
import { persist } from "zustand/middleware";
import type {
  TriviaLevel,
  TriviaTopic,
} from "@/components/games/logic/trivia-questions";

/** localStorage key; also cleared by the test setup's store reset. */
export const TRIVIA_STORAGE_KEY = "family-hub-trivia";
/** Enough to remember every question once, so the oldest come back first. */
const MAX_SEEN = 1000;

/** What a player chose; anything absent follows their age and place in line. */
export interface TriviaChoice {
  level?: TriviaLevel;
  likes?: TriviaTopic[];
}

interface TriviaState {
  /** By member id: their questions' level and favourite topics. */
  choices: Record<string, TriviaChoice>;
  /** Ids of the questions asked on this screen, the oldest first. */
  seen: string[];
  choose: (player: string, choice: TriviaChoice) => void;
  markSeen: (id: string) => void;
}

/** Trivia Trio's memory, per device: who likes what, and what was asked already. */
export const useTriviaStore = create<TriviaState>()(
  persist(
    (set) => ({
      choices: {},
      seen: [],
      choose: (player, choice) =>
        set((state) => ({
          choices: {
            ...state.choices,
            [player]: { ...state.choices[player], ...choice },
          },
        })),
      markSeen: (id) =>
        set((state) => ({
          seen: [...state.seen.filter((s) => s !== id), id].slice(-MAX_SEEN),
        })),
    }),
    {
      name: TRIVIA_STORAGE_KEY,
      partialize: (state) => ({ choices: state.choices, seen: state.seen }),
    },
  ),
);
