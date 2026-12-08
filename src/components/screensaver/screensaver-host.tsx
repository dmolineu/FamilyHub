import { lazy, Suspense, useEffect } from "react";
import { OptionalChunkBoundary } from "@/components/shared/lazy-module";
import { useScreensaverIdle } from "@/hooks";
import { useMealieStore, useScreensaverStore } from "@/stores";

// Split out of the entry chunk: it only loads the first time it is shown.
const Screensaver = lazy(() =>
  import("./screensaver").then((m) => ({ default: m.Screensaver })),
);

interface ScreensaverHostProps {
  /** Signed in and set up; the screensaver never covers login or onboarding. */
  enabled: boolean;
}

/** Starts the screensaver after this device's idle time and shows it. */
export function ScreensaverHost({ enabled }: ScreensaverHostProps) {
  // Taps inside Mealie's frame never reach this page, so while it is open the idle
  // count would run out under a parent's hands. Mealie has its own return timer.
  const mealieOpen = useMealieStore((s) => s.openUrl !== null);
  useScreensaverIdle(enabled && !mealieOpen);
  const isActive = useScreensaverStore((s) => s.isActive);
  const lockedUntil = useScreensaverStore((s) => s.lockedUntil);
  const start = useScreensaverStore((s) => s.start);
  const stop = useScreensaverStore((s) => s.stop);
  const unlock = useScreensaverStore((s) => s.unlock);

  // Signing out while it shows must not leave it covering the login screen.
  useEffect(() => {
    if (!enabled && (isActive || lockedUntil !== null)) unlock();
  }, [enabled, isActive, lockedUntil, unlock]);

  // Keep a locked screen in screensaver until the lock timer runs out.
  useEffect(() => {
    if (!enabled || lockedUntil === null) return;
    const remaining = lockedUntil - Date.now();
    if (remaining <= 0) {
      unlock();
      return;
    }
    if (!isActive) start();
    const timer = window.setTimeout(unlock, remaining);
    return () => window.clearTimeout(timer);
  }, [enabled, lockedUntil, isActive, start, unlock]);

  if (!enabled || !isActive) return null;
  return (
    <OptionalChunkBoundary>
      <Suspense
        fallback={
          <div className="fixed inset-0 z-[200] bg-black" aria-hidden="true" />
        }
      >
        <Screensaver
          onDismiss={stop}
          lockedUntil={lockedUntil}
          onUnlock={unlock}
        />
      </Suspense>
    </OptionalChunkBoundary>
  );
}
