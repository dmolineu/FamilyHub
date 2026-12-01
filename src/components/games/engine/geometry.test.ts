import { describe, expect, it } from "vitest";
import {
  circleRectHit,
  clamp,
  distanceToSegment,
  segmentHitsCircle,
} from "./geometry";

describe("clamp", () => {
  it("keeps a value inside the range", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(11, 0, 10)).toBe(10);
  });
});

describe("distanceToSegment", () => {
  it("measures to the nearest point of the segment, ends included", () => {
    expect(
      distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 }),
    ).toBe(3);
    expect(
      distanceToSegment({ x: 13, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 }),
    ).toBe(5);
    expect(
      distanceToSegment({ x: 2, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 2 }),
    ).toBe(0);
  });
});

describe("segmentHitsCircle", () => {
  it("catches a circle the segment passes straight through, however fast", () => {
    // A long, fast swipe: both ends are far from the circle, the middle crosses it.
    expect(
      segmentHitsCircle(
        { x: 0, y: 50 },
        { x: 100, y: 50 },
        { x: 50, y: 52 },
        3,
      ),
    ).toBe(true);
  });

  it("misses a circle beside the segment", () => {
    expect(
      segmentHitsCircle(
        { x: 0, y: 50 },
        { x: 100, y: 50 },
        { x: 50, y: 60 },
        3,
      ),
    ).toBe(false);
  });
});

describe("circleRectHit", () => {
  const brick = { x: 10, y: 10, w: 10, h: 4 };

  it("is null when the circle is clear of the box", () => {
    expect(circleRectHit({ x: 15, y: 20 }, 1, brick)).toBeNull();
  });

  it("points the normal away from the side that was hit", () => {
    expect(circleRectHit({ x: 15, y: 14.5 }, 1, brick)).toEqual({
      nx: 0,
      ny: 1,
    });
    expect(circleRectHit({ x: 15, y: 9.5 }, 1, brick)).toEqual({
      nx: 0,
      ny: -1,
    });
    expect(circleRectHit({ x: 9.5, y: 12 }, 1, brick)).toEqual({
      nx: -1,
      ny: 0,
    });
    expect(circleRectHit({ x: 20.5, y: 12 }, 1, brick)).toEqual({
      nx: 1,
      ny: 0,
    });
  });

  it("pushes out along the shallowest side when the centre is inside", () => {
    // Just inside the bottom edge.
    expect(circleRectHit({ x: 15, y: 13.8 }, 1, brick)).toEqual({
      nx: 0,
      ny: 1,
    });
  });
});
