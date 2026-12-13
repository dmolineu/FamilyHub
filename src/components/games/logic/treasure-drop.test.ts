import { describe, expect, it } from "vitest";
import {
  DROP_ROUND_MS,
  DROP_WORLD,
  dropWinnerText,
  moveCatcher,
  nearestCatcher,
  newDropState,
  tickDrop,
} from "./treasure-drop";

describe("treasure-drop logic", () => {
  it("spaces 1, 2, or 3 catchers across the 160x90 world and lets siblings pass freely through each other", () => {
    expect(DROP_WORLD).toEqual({ w: 160, h: 90 });
    const s3 = newDropState({ activeSlots: [0, 1, 2], mode: "coop" });
    expect(s3.catchers.map((c) => c.slot)).toEqual([0, 1, 2]);
    expect(s3.catchers[0].x).toBeLessThan(s3.catchers[1].x);
    expect(s3.catchers[1].x).toBeLessThan(s3.catchers[2].x);

    // Move slot 0 all the way past slot 1 & slot 2 to the right side: no collision blocking!
    const crossed = moveCatcher(s3, 0, 135);
    expect(crossed.catchers[0].x).toBe(135);

    // Nearest unclaimed catcher picks the closest free hero to a finger tap.
    expect(nearestCatcher(s3, 35, new Set())).toBe(0);
    expect(nearestCatcher(s3, 35, new Set([0]))).toBe(1);
  });

  it("awards 2x points when the matching sibling catches their themed treasure", () => {
    let s = newDropState({ activeSlots: [0, 2], mode: "coop" });
    const x0 = s.catchers[0].x;
    const x2 = s.catchers[1].x;
    s = {
      ...s,
      drops: [
        // Slot 0 catches slot 2's dino treasure -> regular +10
        { id: 1, x: x0, y: 71, vy: 0.04, kind: "themed", slot: 2 },
        // Slot 2 catches slot 2's dino treasure -> 2x bonus +20!
        { id: 2, x: x2, y: 71, vy: 0.04, kind: "themed", slot: 2 },
      ],
    };
    s = tickDrop(s, 60, () => 0.5);
    expect(s.drops).toHaveLength(0);
    expect(s.catchers[0].score).toBe(10);
    expect(s.catchers[1].score).toBe(20);
    expect(s.catchers[1].cheerMs).toBeGreaterThan(0);
    expect(s.teamScore).toBe(30);
    expect(s.events).toContain("bonus");
  });

  it("hazards trigger a 1s oops wobble and -5 pts (clamped at 0) without ending the 60s round", () => {
    let s = newDropState({ activeSlots: [1], mode: "coop" });
    const x1 = s.catchers[0].x;
    s = {
      ...s,
      teamScore: 3,
      catchers: [{ ...s.catchers[0], score: 3 }],
      drops: [{ id: 1, x: x1, y: 71, vy: 0.04, kind: "hazard", slot: 0 }],
    };
    s = tickDrop(s, 60, () => 0.5);
    expect(s.teamScore).toBe(0);
    expect(s.catchers[0].score).toBe(0);
    expect(s.catchers[0].oopsMs).toBeGreaterThanOrEqual(900);
    expect(s.elapsedMs).toBeLessThan(DROP_ROUND_MS);
    expect(s.events).toContain("bonk");
  });

  it("enters Star Frenzy in the final 10 seconds and crowns the Sibling Vs winner at 60s", () => {
    let s = newDropState({ activeSlots: [0, 1], mode: "vs" });
    s = { ...s, elapsedMs: 50_100 };
    s = tickDrop(s, 100, () => 0.3);
    expect(s.frenzy).toBe(true);

    s = {
      ...s,
      elapsedMs: DROP_ROUND_MS,
      catchers: [
        { ...s.catchers[0], score: 90 },
        { ...s.catchers[1], score: 140 },
      ],
    };
    expect(dropWinnerText(s, ["Hero A", "Hero B", "Hero C"])).toBe(
      "Hero B wins! 140 – 90",
    );
  });
});
