import { describe, expect, it } from "vitest";
import type { HeroSlot } from "./tag-team-dash";
import {
  CATCHER_MAX_X,
  CATCHER_MIN_X,
  catcherAt,
  catcherLane,
  DROP_HERO_SIZE,
  DROP_ROUND_MS,
  DROP_WORLD,
  dropWinnerText,
  laneDividers,
  moveCatcher,
  newDropState,
  tickDrop,
} from "./treasure-drop";

describe("treasure-drop logic", () => {
  it("spaces 1, 2, or 3 catchers across the 160x90 world, each in their own lane", () => {
    expect(DROP_WORLD).toEqual({ w: 160, h: 90 });
    const s3 = newDropState({ activeSlots: [0, 1, 2], mode: "coop" });
    expect(s3.catchers.map((c) => c.slot)).toEqual([0, 1, 2]);
    expect(s3.catchers[0].x).toBeLessThan(s3.catchers[1].x);
    expect(s3.catchers[1].x).toBeLessThan(s3.catchers[2].x);
    for (const c of s3.catchers) {
      const lane = catcherLane(s3, c.slot);
      expect(c.x).toBeGreaterThanOrEqual(lane.minX);
      expect(c.x).toBeLessThanOrEqual(lane.maxX);
    }
    expect(laneDividers(1)).toEqual([]);
    expect(laneDividers(3)).toHaveLength(2);
  });

  it("keeps each player in their own lane so siblings never run into each other", () => {
    for (const slots of [
      [0, 1],
      [0, 1, 2],
    ] as HeroSlot[][]) {
      const s = newDropState({ activeSlots: slots, mode: "coop" });
      const lanes = s.catchers.map((c) => catcherLane(s, c.slot));
      for (let i = 1; i < lanes.length; i++) {
        // Two heroes pressed against the same divider still don't touch.
        expect(lanes[i - 1].maxX + DROP_HERO_SIZE).toBeLessThanOrEqual(
          lanes[i].minX,
        );
      }
    }

    const s3 = newDropState({ activeSlots: [0, 1, 2], mode: "coop" });
    const pushed = moveCatcher(s3, 0, 135);
    expect(pushed.catchers[0].x).toBe(catcherLane(s3, 0).maxX);
    expect(pushed.catchers[0].x).toBeLessThan(s3.catchers[1].x);
    expect(moveCatcher(s3, 2, 5).catchers[2].x).toBe(catcherLane(s3, 2).minX);

    // A solo player still has the whole stage.
    const solo = newDropState({ activeSlots: [1], mode: "coop" });
    expect(moveCatcher(solo, 1, 0).catchers[0].x).toBe(CATCHER_MIN_X);
    expect(moveCatcher(solo, 1, 160).catchers[0].x).toBe(CATCHER_MAX_X);
  });

  it("a finger drives the hero whose lane it touches", () => {
    const s3 = newDropState({ activeSlots: [0, 1, 2], mode: "coop" });
    expect(catcherAt(s3, 2)).toBe(0);
    expect(catcherAt(s3, 80)).toBe(1);
    expect(catcherAt(s3, 158)).toBe(2);
    const s2 = newDropState({ activeSlots: [0, 2], mode: "vs" });
    expect(catcherAt(s2, 79)).toBe(0);
    expect(catcherAt(s2, 81)).toBe(2);
    const solo = newDropState({ activeSlots: [1], mode: "coop" });
    expect(catcherAt(solo, 150)).toBe(1);
  });

  it("drops only fall where one lane's own hero can reach them", () => {
    let seed = 7;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    let s = newDropState({ activeSlots: [0, 1, 2], mode: "coop" });
    const lanes = s.catchers.map((c) => catcherLane(s, c.slot));
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      s = tickDrop(s, 50, rng);
      for (const d of s.drops) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        expect(
          lanes.some((l) => d.x >= l.minX && d.x <= l.maxX),
          `drop at x=${d.x}`,
        ).toBe(true);
      }
    }
    expect(seen.size).toBeGreaterThan(20);
  });

  it("drops identical waves in the exact same relative spot and speed for every player", () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    let s = newDropState({ activeSlots: [0, 1, 2], mode: "vs" });
    const lanes = s.catchers.map((c) => catcherLane(s, c.slot));
    const seen = new Set<number>();
    let waves = 0;
    let sawThemed = false;

    for (let i = 0; i < 300; i++) {
      s = tickDrop(s, 50, rng);
      const fresh = s.drops.filter((d) => !seen.has(d.id));
      for (const d of fresh) seen.add(d.id);
      if (fresh.length === 0) continue;

      expect(fresh.length % 3).toBe(0);
      for (let w = 0; w < fresh.length; w += 3) {
        waves++;
        const [d0, d1, d2] = fresh.slice(w, w + 3);
        // Same lane-relative horizontal offset, vertical position, speed, and kind
        expect(d1.x - lanes[1].left).toBeCloseTo(d0.x - lanes[0].left, 6);
        expect(d2.x - lanes[2].left).toBeCloseTo(d0.x - lanes[0].left, 6);
        expect(d1.y).toBe(d0.y);
        expect(d2.y).toBe(d0.y);
        expect(d1.vy).toBe(d0.vy);
        expect(d2.vy).toBe(d0.vy);
        expect(d1.kind).toBe(d0.kind);
        expect(d2.kind).toBe(d0.kind);
        if (d0.kind === "themed") {
          sawThemed = true;
          // Each lane gets its own hero's 2x themed treasure
          expect([d0.slot, d1.slot, d2.slot]).toEqual([0, 1, 2]);
        }
      }
    }
    expect(waves).toBeGreaterThan(15);
    expect(sawThemed).toBe(true);
  });

  it("each hero faces the way they last slid", () => {
    let s = newDropState({ activeSlots: [0, 1], mode: "coop" });
    expect(s.catchers.map((c) => c.facing)).toEqual([1, 1]);
    const x0 = s.catchers[0].x;
    s = moveCatcher(s, 0, x0 - 5);
    expect(s.catchers[0].facing).toBe(-1);
    expect(s.catchers[1].facing).toBe(1);
    // Holding still (or pressed against the lane edge) keeps the last direction.
    s = moveCatcher(s, 0, s.catchers[0].x);
    expect(s.catchers[0].facing).toBe(-1);
    s = moveCatcher(s, 0, s.catchers[0].x + 3);
    expect(s.catchers[0].facing).toBe(1);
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
