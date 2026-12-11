/**
 * One colour per Pupdoku patch, in patch order. On the wall's panel the old pastels
 * (light blue, lavender, light purple) all looked grey, so two patches could look like
 * one (user, 2026-12-10). These eight are far apart in hue, with one grey, and still
 * light enough for the puppies, the crosses and the dark patch borders. The last two are
 * for 9 and 10 wide boards, which the game doesn't offer today.
 */
export const PATCH_COLOURS = [
  "#fde047", // yellow
  "#93c5fd", // blue
  "#f9a8d4", // pink
  "#86efac", // green
  "#c4b5fd", // purple
  "#fb923c", // orange
  "#5eead4", // teal
  "#e5e7eb", // grey
  "#d9f99d", // lime
  "#f0abfc", // fuchsia
];

/** A square whose puppy breaks a rule; kept apart from every patch colour. */
export const CLASH_COLOUR = "#f87171";
