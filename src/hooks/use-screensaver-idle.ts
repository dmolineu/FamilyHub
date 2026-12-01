import { useEffect } from "react";
import { type ScreensaverDelay, useScreensaverStore } from "@/stores";
import { useIsLargeScreen } from "./use-is-large-screen";

/** "Automatic" on a wall-sized screen. */
export const AUTO_SCREENSAVER_MINUTES = 10;

const ACTIVITY_EVENTS = [
  "pointerdown",
  "keydown",
  "touchstart",
  "wheel",
] as const;

/**
 * Milliseconds of idle time before the screensaver, or null for never.
 * Automatic means the wall only: phones and laptops lock their own screens.
 */
export function resolveScreensaverMs(
  delay: ScreensaverDelay,
  isLargeScreen: boolean,
): number | null {
  if (delay === "off") return null;
  if (delay === "auto") {
    return isLargeScreen ? AUTO_SCREENSAVER_MINUTES * 60 * 1000 : null;
  }
  return delay * 60 * 1000;
}

/**
 * Starts the screensaver after this device's idle time. Any touch, key or
 * scroll restarts the count. Unlike the return-to-Home timer, an open dialog
 * does not hold it off: the screensaver only covers the screen, and whatever
 * was open is still there when it is dismissed. A game does hold it off
 * (`useHoldScreensaver`), because play time is paid for and runs on.
 */
export function useScreensaverIdle(enabled: boolean): void {
  const delay = useScreensaverStore((s) => s.delay);
  const isActive = useScreensaverStore((s) => s.isActive);
  const held = useScreensaverStore((s) => s.holds > 0);
  const isLargeScreen = useIsLargeScreen();
  const idleMs = resolveScreensaverMs(delay, isLargeScreen);

  useEffect(() => {
    // A game on screen holds it off; the idle count starts afresh when the game closes.
    if (!enabled || idleMs === null || isActive || held) return;

    let timer: ReturnType<typeof window.setTimeout> | null = null;
    const schedule = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(
        () => useScreensaverStore.getState().start(),
        idleMs,
      );
    };

    schedule();
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, schedule, { passive: true });
    }
    return () => {
      if (timer) window.clearTimeout(timer);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, schedule);
      }
    };
  }, [enabled, idleMs, isActive, held]);
}

/**
 * Holds the screensaver off while the calling component is on screen: a game, whose
 * paid time runs on whether or not anyone touches the screen (a controller game, or a
 * slow think in Four in a Row).
 */
export function useHoldScreensaver(): void {
  useEffect(() => {
    const { hold, release } = useScreensaverStore.getState();
    hold();
    return release;
  }, []);
}
