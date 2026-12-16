import { useMediaQuery } from "./use-media-query";

/** Tailwind `xl`: below it the bar is full with the date and the family's faces. */
const HEADER_WEATHER_BREAKPOINT = 1280;

/**
 * True when the header bar has room for the forecast (user, 2026-12-16). Home
 * asks too, and shows its weather card only where the bar does not have it.
 */
export function useHeaderHasWeather(): boolean {
  return useMediaQuery(`(min-width: ${HEADER_WEATHER_BREAKPOINT}px)`);
}
