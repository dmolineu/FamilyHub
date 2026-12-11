import { describe, expect, it } from "vitest";
import { BOARD_COLOUR, paintBrickBoard } from "./brick-breaker-game";
import { BRICK_WORLD, newBrickState } from "./logic/brick-breaker";

/** A canvas context that records what is drawn, in order. */
function recordingContext() {
  const calls: Array<{ name: string; args: unknown[]; fill?: string }> = [];
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
  };
  for (const name of [
    "fillRect",
    "strokeRect",
    "beginPath",
    "roundRect",
    "fill",
    "arc",
    "moveTo",
    "lineTo",
    "stroke",
  ]) {
    ctx[name] = (...args: unknown[]) =>
      calls.push({ name, args, fill: String(ctx.fillStyle) });
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

describe("Brick Breaker board", () => {
  // The letterbox around the board was the same colour as the board, so players couldn't
  // see where the walls were (user, 2026-12-10).
  it("fills the board in its own colour first, then edges its three walls", () => {
    const { ctx, calls } = recordingContext();
    paintBrickBoard(ctx, newBrickState());

    expect(calls[0]).toMatchObject({
      name: "fillRect",
      args: [0, 0, BRICK_WORLD.w, BRICK_WORLD.h],
      fill: BOARD_COLOUR,
    });
    const edge = calls.filter((c) => c.name === "lineTo").map((c) => c.args);
    // Up the left wall, across the top, down the right wall; the bottom stays open.
    expect(edge).toEqual([
      [0, 0],
      [BRICK_WORLD.w, 0],
      [BRICK_WORLD.w, BRICK_WORLD.h],
    ]);
    expect(calls.some((c) => c.name === "stroke")).toBe(true);
  });
});
