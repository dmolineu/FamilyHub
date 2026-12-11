import { describe, expect, it } from "vitest";
import { CLASH_COLOUR, PATCH_COLOURS } from "./pupduku-colours";

/** Hue (0-360) and saturation (0-1) of a #rrggbb colour. */
function hueOf(hex: string): { hue: number; saturation: number } {
  const [r, g, b] = [1, 3, 5].map(
    (i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255,
  );
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const light = (max + min) / 2;
  const saturation = d === 0 ? 0 : d / (1 - Math.abs(2 * light - 1));
  let hue = 0;
  if (d > 0) {
    if (max === r) hue = ((g - b) / d) % 6;
    else if (max === g) hue = (b - r) / d + 2;
    else hue = (r - g) / d + 4;
  }
  return { hue: (hue * 60 + 360) % 360, saturation };
}

const apart = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return Math.min(d, 360 - d);
};

describe("Pupduku patch colours", () => {
  // On the wall's panel, light blue, lavender and light purple all looked grey, so two
  // patches could look like one (user, 2026-12-10).
  it("gives the eight patches of an 8 x 8 board clearly different colours", () => {
    const eight = PATCH_COLOURS.slice(0, 8).map(hueOf);
    const coloured = eight.filter((c) => c.saturation > 0.25);
    // At most one neutral (grey) patch.
    expect(eight.length - coloured.length).toBeLessThanOrEqual(1);
    for (let i = 0; i < coloured.length; i++)
      for (let j = i + 1; j < coloured.length; j++)
        expect(apart(coloured[i].hue, coloured[j].hue)).toBeGreaterThanOrEqual(
          20,
        );
  });

  it("keeps clash red apart from every patch colour", () => {
    const clash = hueOf(CLASH_COLOUR).hue;
    for (const colour of PATCH_COLOURS.slice(0, 8)) {
      const { hue, saturation } = hueOf(colour);
      if (saturation > 0.25)
        expect(apart(hue, clash)).toBeGreaterThanOrEqual(25);
    }
  });
});
