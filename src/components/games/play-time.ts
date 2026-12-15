import type { GameSettings } from "@/lib/types";

/**
 * Lengths and prices of play time, shared by the start screen and "Time's up! Add
 * time?" so both offer the same choices. The server has the last word on every rule.
 */

/** The longest session, or added time, anyone can have at once (user, 2026-12-14). */
export const MAX_PLAY_MINUTES = 60;

/** What a session may cost, in points (user, 2026-11-29: as few as 2, at most 15). */
const POINT_CHOICES = [2, 5, 10, 15];

/** The most a kid may spend on one session when the server doesn't say. */
export const DEFAULT_MAX_POINTS = 15;

/**
 * What parents may pick with one tap: they play free, any length up to an hour
 * (user, 2026-12-01; the hour since 2026-12-14). A parent's gift to a kid offers the same.
 */
export const PARENT_LENGTHS = [15, 30, 45, 60];

/** A kid's lengths: whole blocks at the point choices the family's price allows, up to an hour. */
export function lengthsFor(settings: GameSettings): number[] {
  const max = settings.maxPointsPerSession ?? DEFAULT_MAX_POINTS;
  const lengths = POINT_CHOICES.filter(
    (points) => points % settings.pointsPerBlock === 0 && points <= max,
  ).map((points) => (points / settings.pointsPerBlock) * settings.blockMinutes);
  const choices =
    lengths.length > 0
      ? lengths
      : [1, 2, 3, 4].map((blocks) => blocks * settings.blockMinutes);
  return choices.filter((minutes) => minutes <= MAX_PLAY_MINUTES);
}

/** What a kid pays for a length, in points. */
export function costOf(minutes: number, settings: GameSettings): number {
  return (minutes / settings.blockMinutes) * settings.pointsPerBlock;
}
