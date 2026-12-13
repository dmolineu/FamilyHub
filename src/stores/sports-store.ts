import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface SportsState {
  /** Per device: the calendar's "Sports" pill hides followed teams' games. */
  hideSports: boolean;
  /**
   * Games whose hidden score someone revealed on this device. Never persisted: a
   * reload hides them again, as no one may have wanted to see them.
   */
  revealedGameIds: string[];
  /**
   * Games whose live-overlay card someone closed on this device (user, 2026-12-13:
   * the X hides it for the rest of that game). Persisted, so a reload of the wall does
   * not bring it back; pruned once the game leaves the live list.
   */
  dismissedGameIds: string[];
  setHideSports: (hide: boolean) => void;
  reveal: (gameId: string) => void;
  dismiss: (gameId: string) => void;
  /** Forgets closed games that are no longer in the live list. */
  pruneDismissed: (liveGameIds: readonly string[]) => void;
}

export const useSportsStore = create<SportsState>()(
  persist(
    (set) => ({
      hideSports: false,
      revealedGameIds: [],
      dismissedGameIds: [],
      setHideSports: (hideSports) => set({ hideSports }),
      reveal: (gameId) =>
        set((state) =>
          state.revealedGameIds.includes(gameId)
            ? state
            : { revealedGameIds: [...state.revealedGameIds, gameId] },
        ),
      dismiss: (gameId) =>
        set((state) =>
          state.dismissedGameIds.includes(gameId)
            ? state
            : { dismissedGameIds: [...state.dismissedGameIds, gameId] },
        ),
      pruneDismissed: (liveGameIds) =>
        set((state) => {
          const kept = state.dismissedGameIds.filter((id) =>
            liveGameIds.includes(id),
          );
          return kept.length === state.dismissedGameIds.length
            ? state
            : { dismissedGameIds: kept };
        }),
    }),
    {
      name: "family-hub-sports",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        hideSports: state.hideSports,
        dismissedGameIds: state.dismissedGameIds,
      }),
    },
  ),
);
