import type { SportsGame } from "@/lib/types";

/**
 * How long a finished game's "Final" card stays, from when the server first saw it
 * final. The server uses the same 30 minutes (sports.overlay-final-linger); this copy
 * only takes a card away between two refreshes.
 */
export const FINAL_LINGER_MS = 30 * 60 * 1000;
/** A card whose data is older than this says how old it is. */
const STALE_AFTER_MS = 2 * 60 * 1000;

/**
 * The games the overlay shows: live ones and finals under 30 minutes old, minus the
 * ones closed on this device, newest start on top. Games not started yet are left
 * out: the overlay is for games going on.
 */
export function overlayGames(
  games: SportsGame[],
  now: Date,
  dismissedIds: readonly string[],
): SportsGame[] {
  return games
    .filter((game) => !dismissedIds.includes(game.id))
    .filter(
      (game) =>
        game.state === "LIVE" ||
        (game.state === "FINAL" &&
          game.finalAt !== null &&
          now.getTime() - new Date(game.finalAt).getTime() < FINAL_LINGER_MS),
    )
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
}

/** Whole minutes since the game was last read from its source. */
export function minutesSinceUpdate(game: SportsGame, now: Date): number {
  return Math.floor(
    (now.getTime() - new Date(game.updatedAt).getTime()) / 60000,
  );
}

/** Whether a live card should say how old its data is. */
export function isStale(game: SportsGame, now: Date): boolean {
  return (
    game.state === "LIVE" &&
    now.getTime() - new Date(game.updatedAt).getTime() > STALE_AFTER_MS
  );
}
