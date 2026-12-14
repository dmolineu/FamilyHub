import { describe, expect, it } from "vitest";
import {
  GARDEN_GROW_MS,
  GARDEN_ROUND_MS,
  GARDEN_WORLD,
  type GardenState,
  gardenBlooms,
  newGardenState,
  plotCenter,
  tapGarden,
  tickGarden,
} from "./garden-grow";

const mid = () => 0.5;
/** No weeds ever: their timer never runs out within a test. */
const calm = (s: GardenState): GardenState => ({ ...s, nextWeedIn: 999_999 });
const tapPlot = (s: GardenState, i: number) => {
  const c = plotCenter(s, i);
  return tapGarden(s, c.x, c.y);
};
/** Waters plot i and lets it grow one stage. */
function waterAndGrow(s: GardenState, i: number): GardenState {
  return tickGarden(tapPlot(s, i), GARDEN_GROW_MS, mid);
}
/** Waits until plot i is thirsty again (at most 5 s). */
function untilThirsty(s: GardenState, i: number): GardenState {
  let out = s;
  for (let t = 0; t < 5000; t += 100) {
    const p = out.plots[i];
    if (p.kind === "plant" && p.thirsty) return out;
    out = tickGarden(out, 100, mid);
  }
  return out;
}

describe("garden-grow logic", () => {
  it("gives each picked kid their own bed, side by side, with plots to plant", () => {
    expect(GARDEN_WORLD).toEqual({ w: 160, h: 90 });
    expect(GARDEN_ROUND_MS).toBe(90_000);
    const two = newGardenState({ players: [2, 0] });
    expect(two.beds).toEqual([0, 2]);
    expect(two.plots).toHaveLength(12);
    expect(two.plots.every((p) => p.kind === "empty")).toBe(true);
    // Plots of the second bed sit on the right half.
    const lastBed = two.plots.findIndex((p) => p.bed === 1);
    expect(plotCenter(two, lastBed).x).toBeGreaterThan(80);
    expect(newGardenState({ players: [1] }).plots).toHaveLength(10);
    expect(newGardenState({ players: [0, 1, 2] }).plots).toHaveLength(12);
    expect(newGardenState().beds).toEqual([0]);
  });

  it("a tap plants a seed that is thirsty straight away; water makes it grow", () => {
    let s = tapPlot(calm(newGardenState({ players: [0] })), 0);
    expect(s.plots[0]).toMatchObject({
      kind: "plant",
      stage: 0,
      thirsty: true,
    });
    s = tapPlot(s, 0);
    expect(s.plots[0]).toMatchObject({ stage: 0, thirsty: false });
    expect(s.score).toBe(5);
    s = tickGarden(s, GARDEN_GROW_MS, mid);
    expect(s.plots[0]).toMatchObject({ stage: 1 });
  });

  it("watering a plant that isn't thirsty does nothing", () => {
    let s = tapPlot(tapPlot(calm(newGardenState({ players: [0] })), 0), 0);
    const before = s.score;
    s = tapPlot(s, 0);
    expect(s.score).toBe(before);
    expect(s.plots[0]).toMatchObject({ thirsty: false });
  });

  it("three waterings make a bloom worth 30, and a bloom needs no more water", () => {
    let s = tapPlot(calm(newGardenState({ players: [0] })), 0);
    s = waterAndGrow(s, 0);
    s = waterAndGrow(untilThirsty(s, 0), 0);
    s = waterAndGrow(untilThirsty(s, 0), 0);
    expect(s.plots[0]).toMatchObject({ kind: "plant", stage: 3 });
    expect(s.score).toBe(3 * 5 + 30);
    expect(gardenBlooms(s)).toBe(1);
    s = tickGarden(s, 10_000, mid);
    expect(s.plots[0]).toMatchObject({ stage: 3, thirsty: false });
  });

  it("weeds pop up on empty plots; pulling one scores 10", () => {
    let s = { ...newGardenState({ players: [0, 1] }), nextWeedIn: 10 };
    s = tapPlot(s, 0);
    s = tickGarden(s, 20, mid);
    const weed = s.plots.findIndex((p) => p.kind === "weed");
    expect(weed).toBeGreaterThan(0);
    s = tapPlot(s, weed);
    expect(s.plots[weed].kind).toBe("empty");
    expect(s.score).toBe(10);
  });

  it("a weed slows the growing in its own bed only", () => {
    let s = calm(newGardenState({ players: [0, 1] }));
    const bed0 = s.plots.findIndex((p) => p.bed === 0);
    const bed1 = s.plots.findIndex((p) => p.bed === 1);
    s = tapPlot(tapPlot(s, bed0), bed0);
    s = tapPlot(tapPlot(s, bed1), bed1);
    const weedSpot = s.plots.findIndex((p, i) => p.bed === 0 && i !== bed0);
    s = {
      ...s,
      plots: s.plots.map((p, i) =>
        i === weedSpot ? { ...p, kind: "weed" } : p,
      ),
    };
    s = tickGarden(s, GARDEN_GROW_MS, mid);
    expect(s.plots[bed1]).toMatchObject({ stage: 1 });
    expect(s.plots[bed0]).toMatchObject({ stage: 0 });
  });

  it("the round ends after 90 seconds, and then the garden stays as it is", () => {
    let s = tapPlot(calm(newGardenState({ players: [0] })), 0);
    s = tickGarden(s, GARDEN_ROUND_MS, mid);
    expect(s.over).toBe(true);
    const after = tapPlot(tickGarden(s, 1000, mid), 1);
    expect(after.plots[1].kind).toBe("empty");
    expect(after.elapsedMs).toBe(GARDEN_ROUND_MS);
  });
});
