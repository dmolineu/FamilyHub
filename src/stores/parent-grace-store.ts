import { create } from "zustand";
import { useScreensaverStore } from "./screensaver-store";
import { useThemeStore } from "./theme-store";

/**
 * How long a parent's PIN or app code holds on this device: 5 minutes from the
 * unlock, however busy they are (user, 2026-12-01). The server's pass lasts the
 * same, so the two end together.
 */
export const PARENT_GRACE_MS = 5 * 60 * 1000;

/** It ends sooner after this long without a tap or a key on this device. */
export const PARENT_GRACE_IDLE_MS = 2 * 60 * 1000;

/** A parent who unlocked on this device in the last 5 minutes. */
export interface ParentGrace {
  approverMemberId: string;
  approverName: string;
  /**
   * What goes in place of their PIN: the server's pass, or the PIN itself when
   * an older server gave no pass. Held in memory only, never stored.
   */
  pin: string;
  /** When it ends (epoch ms): the pass's own end, at most 5 minutes away. */
  expiresAt: number;
}

interface ParentGraceState {
  grace: ParentGrace | null;
  /** Why the last grace ended early, to show where a PIN is asked again; null for Lock. */
  endedBecause: string | null;
  /** Starts (or replaces) the grace and begins watching for what ends it. */
  start: (grace: ParentGrace) => void;
  /** Ends it now, saying why (null when a parent tapped Lock). */
  end: (reason: string | null) => void;
}

const ENDED_AFTER_5_MINUTES =
  "Locked: 5 minutes since the PIN. Enter a PIN to carry on.";
const ENDED_IDLE =
  "Locked after 2 minutes without a tap. Enter a PIN to carry on.";
const ENDED_SCREENSAVER = "Locked when the screensaver started.";
const ENDED_OTHER_PROFILE =
  "Locked when another profile was chosen. Enter a PIN to carry on.";

/** Undoes everything the current grace is watching; empty when none is. */
let stopWatching: () => void = () => {};

/**
 * Watches for what ends a grace early (user, 2026-12-01): the 5 minutes, 2
 * minutes without a tap, the screensaver, or another person's profile chosen
 * on this screen. Lives here rather than in a component so it works the same
 * whichever screen is showing, and needs nothing mounted.
 */
function watch(grace: ParentGrace, end: (reason: string) => void): () => void {
  const lifetime = Math.min(grace.expiresAt - Date.now(), PARENT_GRACE_MS);
  const expiry = window.setTimeout(
    () => end(ENDED_AFTER_5_MINUTES),
    Math.max(0, lifetime),
  );

  let idle = window.setTimeout(() => end(ENDED_IDLE), PARENT_GRACE_IDLE_MS);
  const touched = () => {
    window.clearTimeout(idle);
    idle = window.setTimeout(() => end(ENDED_IDLE), PARENT_GRACE_IDLE_MS);
  };
  // Capture phase: taps in dialogs and drawers count too.
  document.addEventListener("pointerdown", touched, true);
  document.addEventListener("keydown", touched, true);

  const stopScreensaver = useScreensaverStore.subscribe((state) => {
    if (state.isActive) end(ENDED_SCREENSAVER);
  });

  // Choosing someone else's profile (header avatar or Menu name) ends it. The
  // parent's own profile, or the screen reverting to its own look, does not.
  let shown = useThemeStore.getState().person?.memberId ?? null;
  const stopTheme = useThemeStore.subscribe((state) => {
    const now = state.person?.memberId ?? null;
    if (now === shown) return;
    shown = now;
    if (now !== null && now !== grace.approverMemberId) {
      end(ENDED_OTHER_PROFILE);
    }
  });

  return () => {
    window.clearTimeout(expiry);
    window.clearTimeout(idle);
    document.removeEventListener("pointerdown", touched, true);
    document.removeEventListener("keydown", touched, true);
    stopScreensaver();
    stopTheme();
  };
}

/**
 * The parent who unlocked on this device, so nobody is asked for a PIN again
 * for 5 minutes, on any screen (user, 2026-12-01). Not persisted: a reload
 * asks again, and the pass never reaches storage.
 */
export const useParentGraceStore = create<ParentGraceState>()((set, get) => {
  const end = (reason: string | null) => {
    stopWatching();
    stopWatching = () => {};
    if (get().grace === null && reason !== null) return;
    set({ grace: null, endedBecause: reason });
  };
  return {
    grace: null,
    endedBecause: null,
    start: (grace) => {
      stopWatching();
      set({ grace, endedBecause: null });
      stopWatching = watch(grace, end);
    },
    end,
  };
});
