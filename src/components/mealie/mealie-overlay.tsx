import { ArrowLeft, ChefHat } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ParentLock } from "@/components/settings/parent-lock";
import { Button } from "@/components/ui/button";
import { useBackHandler } from "@/hooks";

/** The warning shows this long before Mealie goes back to FamilyHub. */
const WARNING_MS = 60 * 1000;

interface MealieOverlayProps {
  /** The Mealie page to show: its home, or one recipe. */
  url: string;
  /** Ask a parent's PIN first (the Recipes button); a dinner's recipe link does not. */
  needsPin: boolean;
  /** Minutes until the screen goes back to FamilyHub. */
  returnMinutes: number;
  onClose: () => void;
}

/** Tells the overlay that ParentLock let its children through. */
function Unlocked({ onUnlocked }: { onUnlocked: () => void }) {
  useEffect(() => {
    onUnlocked();
  }, [onUnlocked]);
  return null;
}

/**
 * Mealie over the whole screen, with a large Back button that stays on top. FamilyHub
 * stays loaded underneath, so going back is instant.
 *
 * Taps inside Mealie never reach FamilyHub (it is another site in a frame), so this
 * cannot tell an idle screen from someone cooking. Instead of an idle timer it goes
 * back after a fixed time, and a minute before that it shows a large "Keep Mealie
 * open" button that starts the time again. That keeps the wall from staying on Mealie
 * overnight without cutting a parent off mid-recipe.
 *
 * The PIN gate only guards opening. Once Mealie shows, the parent's 5-minute PIN grace
 * may end (it cannot see taps in the frame either) without closing Mealie.
 */
export function MealieOverlay({
  url,
  needsPin,
  returnMinutes,
  onClose,
}: MealieOverlayProps) {
  const [unlocked, setUnlocked] = useState(!needsPin);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [warning, setWarning] = useState(false);
  useBackHandler(true, onClose);

  const startClock = useCallback(() => {
    setWarning(false);
    setDeadline(Date.now() + returnMinutes * 60 * 1000);
  }, [returnMinutes]);

  const unlock = useCallback(() => setUnlocked(true), []);

  useEffect(() => {
    if (unlocked) startClock();
  }, [unlocked, startClock]);

  useEffect(() => {
    if (deadline === null) return;
    const remaining = deadline - Date.now();
    const warnTimer = window.setTimeout(
      () => setWarning(true),
      Math.max(0, remaining - WARNING_MS),
    );
    const closeTimer = window.setTimeout(onClose, Math.max(0, remaining));
    return () => {
      window.clearTimeout(warnTimer);
      window.clearTimeout(closeTimer);
    };
  }, [deadline, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mealie recipes"
      // A solid base: theme packs make the app's own surfaces see-through.
      className="fixed inset-0 z-[150] flex flex-col bg-background"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-border bg-card px-4 py-3">
        <Button
          type="button"
          size="lg"
          className="min-h-14 px-6 text-lg"
          onClick={onClose}
        >
          <ArrowLeft className="h-6 w-6" aria-hidden="true" />
          Back to FamilyHub
        </Button>
        <span className="flex items-center gap-2 text-lg font-semibold text-foreground">
          <ChefHat className="h-6 w-6" aria-hidden="true" />
          Mealie
        </span>
        {warning ? (
          <div
            role="status"
            className="ml-auto flex flex-wrap items-center gap-3 rounded-lg bg-amber-100 px-4 py-2 text-amber-950"
          >
            <span className="text-base font-medium">
              Going back to FamilyHub in a minute.
            </span>
            <Button
              type="button"
              size="lg"
              className="min-h-12"
              onClick={startClock}
            >
              Keep Mealie open
            </Button>
          </div>
        ) : null}
      </div>
      {unlocked ? (
        <iframe
          title="Mealie"
          src={url}
          // Cook mode keeps the screen awake from inside the frame.
          allow="screen-wake-lock; fullscreen; clipboard-write"
          className="w-full flex-1 border-0 bg-white"
        />
      ) : (
        <div className="mx-auto w-full max-w-md flex-1 overflow-y-auto px-4">
          <ParentLock isOpen prompt="Who is opening Mealie?">
            <Unlocked onUnlocked={unlock} />
          </ParentLock>
        </div>
      )}
    </div>
  );
}
