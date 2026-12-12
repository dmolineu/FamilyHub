import { describe, expect, it } from "vitest";
import { paintFruitChop, TRAIL_MS, type Trail } from "./fruit-chop-art";
import { newFruitState } from "./logic/fruit-chop";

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
