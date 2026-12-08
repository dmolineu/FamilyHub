import { lazy, Suspense } from "react";
import { OptionalChunkBoundary } from "@/components/shared/lazy-module";
import { useMealieStore } from "@/stores";

// Split out of the entry chunk: it only loads the first time Mealie opens.
const MealieOverlay = lazy(() =>
  import("./mealie-overlay").then((m) => ({ default: m.MealieOverlay })),
);

/** Shows Mealie over FamilyHub while one of its pages is open. */
export function MealieOverlayHost() {
  const openUrl = useMealieStore((s) => s.openUrl);
  const needsPin = useMealieStore((s) => s.needsPin);
  const returnMinutes = useMealieStore((s) => s.returnMinutes);
  const close = useMealieStore((s) => s.close);

  if (!openUrl) return null;
  return (
    <OptionalChunkBoundary>
      <Suspense
        fallback={
          <div
            className="fixed inset-0 z-[150] bg-background"
            aria-hidden="true"
          />
        }
      >
        <MealieOverlay
          // A new page starts its own PIN gate and clock.
          key={openUrl}
          url={openUrl}
          needsPin={needsPin}
          returnMinutes={returnMinutes}
          onClose={close}
        />
      </Suspense>
    </OptionalChunkBoundary>
  );
}
