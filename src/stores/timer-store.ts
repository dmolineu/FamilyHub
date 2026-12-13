import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface KitchenTimer {
  id: string;
  label: string;
  durationSec: number;
  /** Epoch ms when timer ends (null when paused). */
  endsAt: number | null;
  /** Remaining seconds when paused. */
  pausedRemainingSec: number | null;
  announced: boolean;
}

interface TimerState {
  timers: KitchenTimer[];
  addTimer: (label: string, minutes: number) => void;
  togglePause: (id: string) => void;
  removeTimer: (id: string) => void;
  markAnnounced: (id: string) => void;
}

export const useTimerStore = create<TimerState>()(
  persist(
    (set) => ({
      timers: [],
      addTimer: (label, minutes) => {
        const sec = Math.max(10, Math.round(minutes * 60));
        const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        set((s) => ({
          timers: [
            ...s.timers,
            {
              id,
              label: label.trim() || `${minutes} min timer`,
              durationSec: sec,
              endsAt: Date.now() + sec * 1000,
              pausedRemainingSec: null,
              announced: false,
            },
          ],
        }));
      },
      togglePause: (id) =>
        set((s) => ({
          timers: s.timers.map((t) => {
            if (t.id !== id) return t;
            if (t.endsAt !== null) {
              const rem = Math.max(
                0,
                Math.ceil((t.endsAt - Date.now()) / 1000),
              );
              return { ...t, endsAt: null, pausedRemainingSec: rem };
            }
            const rem = t.pausedRemainingSec ?? t.durationSec;
            return {
              ...t,
              endsAt: Date.now() + rem * 1000,
              pausedRemainingSec: null,
              announced: false,
            };
          }),
        })),
      removeTimer: (id) =>
        set((s) => ({ timers: s.timers.filter((t) => t.id !== id) })),
      markAnnounced: (id) =>
        set((s) => ({
          timers: s.timers.map((t) =>
            t.id === id ? { ...t, announced: true } : t,
          ),
        })),
    }),
    { name: "family-hub-timers" },
  ),
);

export function remainingSeconds(t: KitchenTimer, nowMs: number): number {
  if (t.endsAt === null) return t.pausedRemainingSec ?? 0;
  return Math.max(0, Math.ceil((t.endsAt - nowMs) / 1000));
}

export function formatTimerClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
