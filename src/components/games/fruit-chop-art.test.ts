import { describe, expect, it } from "vitest";
import {
  paintFruitChop,
  paintFruitStill,
  TRAIL_MS,
  type Trail,
} from "./fruit-chop-art";
import { FRUIT_WORLD, newFruitState } from "./logic/fruit-chop";

function recordingContext() {
  const calls: string[] = [];
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
  };
  for (const name of [
    "save",
    "restore",
    "beginPath",
    "moveTo",
    "lineTo",
    "stroke",
    "fill",
    "fillRect",
    "arc",
    "ellipse",
    "translate",
    "rotate",
    "quadraticCurveTo",
    "closePath",
  ]) {
    ctx[name] = () => calls.push(name);
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("Fruit Chop blade trails", () => {
  // The wall's Pi stuttered while slicing (52-56 fps, 2026-12-12): each trail was up to
  // ~20 strokes, each in its own style. Now at most three, newest brightest and widest.
  it("draws a long trail in at most three strokes", () => {
    const now = 1000;
    const trail: Trail = Array.from({ length: 25 }, (_, i) => ({
      x: i * 2,
      y: i,
      t: now - TRAIL_MS + (i * TRAIL_MS) / 25,
    }));
    const { ctx, calls } = recordingContext();
    paintFruitChop(
      ctx,
      { ...newFruitState(), fruits: [], pieces: [], flashMs: 0 },
      [trail],
      now,
      false,
    );
    const strokes = calls.filter((c) => c === "stroke").length;
    expect(strokes).toBeGreaterThan(0);
    expect(strokes).toBeLessThanOrEqual(3);
    expect(calls.filter((c) => c === "lineTo").length).toBeGreaterThan(10);
  });

  it("draws nothing for a trail that has faded", () => {
    const trail: Trail = [
      { x: 0, y: 0, t: 0 },
      { x: 5, y: 5, t: 1 },
    ];
    const { ctx, calls } = recordingContext();
    paintFruitChop(
      ctx,
      { ...newFruitState(), fruits: [], pieces: [], flashMs: 0 },
      [trail],
      5000,
      false,
    );
    expect(calls).not.toContain("stroke");
  });
});

describe("Fruit Chop's still background", () => {
  // The canvas was see-through over a CSS gradient, and the wall's Pi blended the whole
  // board every frame (54 fps, 2026-12-12). The gradient is now painted into the cached
  // still layer, so each frame starts from an opaque copy.
  it("covers the whole board with an opaque gradient", () => {
    const rects: number[][] = [];
    const stops: string[] = [];
    const ctx = {
      fillStyle: "" as unknown,
      createRadialGradient: () => ({
        addColorStop: (_at: number, colour: string) => stops.push(colour),
      }),
      fillRect: (...r: number[]) => rects.push(r),
    } as unknown as CanvasRenderingContext2D;
    paintFruitStill(ctx);
    // At least the board; more covers the letterbox bars beside it too.
    expect(rects).toHaveLength(1);
    const [x, y, w, h] = rects[0];
    expect(x).toBeLessThanOrEqual(0);
    expect(y).toBeLessThanOrEqual(0);
    expect(x + w).toBeGreaterThanOrEqual(FRUIT_WORLD.w);
    expect(y + h).toBeGreaterThanOrEqual(FRUIT_WORLD.h);
    expect(stops).toEqual(["#7a4a2a", "#4a2a16"]);
  });
});
