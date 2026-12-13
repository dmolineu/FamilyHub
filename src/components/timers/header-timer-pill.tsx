import { Timer } from "lucide-react";
import { lazy, Suspense, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { useDisplayStore } from "@/stores/display-store";
import {
  formatTimerClock,
  remainingSeconds,
  useTimerStore,
} from "@/stores/timer-store";

const TimersSheet = lazy(() =>
  import("./timers-sheet").then((m) => ({ default: m.TimersSheet })),
);

/** Compact kitchen & routine timer pill in AppHeader with wall TTS when done. */
export function HeaderTimerPill({ className }: { className?: string }) {
  const timers = useTimerStore((s) => s.timers);
  const markAnnounced = useTimerStore((s) => s.markAnnounced);
  const isWall = useDisplayStore((s) => s.mode === "wall");
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasRunning = timers.some((t) => t.endsAt !== null);

  useEffect(() => {
    if (!hasRunning && !open) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hasRunning, open]);

  useEffect(() => {
    for (const t of timers) {
      if (
        t.endsAt !== null &&
        !t.announced &&
        remainingSeconds(t, nowMs) === 0
      ) {
        markAnnounced(t.id);
        if (
          isWall &&
          typeof window !== "undefined" &&
          "speechSynthesis" in window
        ) {
          try {
            const utter = new SpeechSynthesisUtterance(
              `${t.label} timer is done!`,
            );
            window.speechSynthesis.speak(utter);
          } catch {
            // Ignore TTS errors in headless/test environments
          }
        }
      }
    }
  }, [timers, nowMs, isWall, markAnnounced]);

  const soonest = timers.reduce<{ label: string; rem: number } | null>(
    (best, t) => {
      const rem = remainingSeconds(t, nowMs);
      if (!best || rem < best.rem) return { label: t.label, rem };
      return best;
    },
    null,
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Kitchen timers"
        data-testid="header-timer-button"
        className={cn(
          "flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-foreground/75 transition-colors hover:bg-muted hover:text-foreground",
          soonest &&
            soonest.rem === 0 &&
            "animate-pulse bg-red-600/15 text-red-700 dark:text-red-300",
          soonest &&
            soonest.rem > 0 &&
            "bg-primary/10 text-primary font-semibold",
          className,
        )}
      >
        <Timer className="h-5 w-5 shrink-0" />
        {soonest && (
          <span className="font-mono text-xs font-bold">
            {soonest.rem === 0 ? "Done!" : formatTimerClock(soonest.rem)}
          </span>
        )}
      </button>

      {open && (
        <Suspense fallback={null}>
          <TimersSheet
            isOpen={open}
            onClose={() => setOpen(false)}
            nowMs={nowMs}
          />
        </Suspense>
      )}
    </>
  );
}
