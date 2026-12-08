import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { MEALIE_STORAGE_KEY } from "@/lib/constants";

/** How long Mealie stays over FamilyHub before the screen goes back (user, 2026-11-30). */
export const DEFAULT_MEALIE_RETURN_MINUTES = 20;

/** The return times a parent can pick for this screen. */
export const MEALIE_RETURN_MINUTES = [10, 20, 30, 45, 60] as const;

function isOffered(minutes: unknown): minutes is number {
  return (MEALIE_RETURN_MINUTES as readonly unknown[]).includes(minutes);
}

interface MealieState {
  /** The Mealie page shown over FamilyHub, or null when none is. */
  openUrl: string | null;
  /** Whether a parent's PIN is asked before it shows (the Recipes button). */
  needsPin: boolean;
  /** Per device: the wall and a phone choose separately. */
  returnMinutes: number;
  open: (url: string, options: { needsPin: boolean }) => void;
  close: () => void;
  setReturnMinutes: (minutes: number) => void;
}

/**
 * Mealie shown over FamilyHub. FamilyHub stays loaded underneath, so going back is
 * instant. Only the return time is kept across reloads: a reload always lands on
 * FamilyHub.
 */
export const useMealieStore = create<MealieState>()(
  persist(
    (set) => ({
      openUrl: null,
      needsPin: false,
      returnMinutes: DEFAULT_MEALIE_RETURN_MINUTES,
      open: (url, { needsPin }) => set({ openUrl: url, needsPin }),
      close: () => set({ openUrl: null, needsPin: false }),
      setReturnMinutes: (minutes) => {
        if (isOffered(minutes)) set({ returnMinutes: minutes });
      },
    }),
    {
      name: MEALIE_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ returnMinutes: state.returnMinutes }),
      merge: (persisted, current) => {
        const stored = (persisted as { returnMinutes?: unknown } | undefined)
          ?.returnMinutes;
        return {
          ...current,
          returnMinutes: isOffered(stored) ? stored : current.returnMinutes,
        };
      },
    },
  ),
);
