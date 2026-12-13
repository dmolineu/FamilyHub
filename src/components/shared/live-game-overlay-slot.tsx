import { lazy, Suspense, useEffect } from "react";
import { useLiveGames } from "@/api";
import { overlayGames } from "@/lib/sports-overlay";
import { useSportsStore } from "@/stores/sports-store";
import { OptionalChunkBoundary } from "./lazy-module";

// The cards load only once a followed game is on, which keeps them out of the entry
// bundle every device downloads.
const LiveGameOverlay = lazy(() =>
  import("./live-game-overlay").then((m) => ({ default: m.LiveGameOverlay })),
);

/**
 * Where the live-game overlay sits, on every screen (user, 2026-12-13). Costs one
 * small request every five minutes while no game is on, and nothing else.
 */
export function LiveGameOverlaySlot() {
  const games = useLiveGames().data;
  const dismissed = useSportsStore((state) => state.dismissedGameIds);
  const pruneDismissed = useSportsStore((state) => state.pruneDismissed);

  // A closed game is forgotten once it leaves the list, so the stored list never grows.
  useEffect(() => {
    if (games) pruneDismissed(games.map((game) => game.id));
  }, [games, pruneDismissed]);

  if (!games || overlayGames(games, new Date(), dismissed).length === 0) {
    return null;
  }
  return (
    <OptionalChunkBoundary>
      <Suspense fallback={null}>
        <LiveGameOverlay />
      </Suspense>
    </OptionalChunkBoundary>
  );
}
