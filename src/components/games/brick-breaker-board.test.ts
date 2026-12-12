import { describe, expect, it } from "vitest";
import {
  BOARD_COLOUR,
  brickStillKey,
  paintBrickBoard,
  paintBrickMoving,
  paintBrickStill,
} from "./brick-breaker-game";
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

describe("Brick Breaker drawing in two layers", () => {
  // The wall's Pi drew the whole board every frame and managed only 30 fps; drawn once
  // and copied, with the paddle and ball on top, it holds 60 (2026-12-11).
  it("draws the board, walls and bricks as the still part, with no ball or paddle", () => {
    const { ctx, calls } = recordingContext();
    paintBrickStill(ctx, newBrickState());
    expect(calls[0]).toMatchObject({ name: "fillRect", fill: BOARD_COLOUR });
    expect(calls.some((c) => c.name === "arc")).toBe(false);
    expect(calls.filter((c) => c.name === "roundRect").length).toBe(
      newBrickState().bricks.length,
    );
  });

  it("draws only the paddle and ball as the moving part", () => {
    const { ctx, calls } = recordingContext();
    paintBrickMoving(ctx, newBrickState());
    expect(calls.filter((c) => c.name === "roundRect")).toHaveLength(1);
    expect(calls.filter((c) => c.name === "arc")).toHaveLength(1);
    expect(calls.some((c) => c.fill === BOARD_COLOUR)).toBe(false);
  });

  it("is the two parts together for a whole frame", () => {
    const whole = recordingContext();
    paintBrickBoard(whole.ctx, newBrickState());
    const parts = recordingContext();
    paintBrickStill(parts.ctx, newBrickState());
    paintBrickMoving(parts.ctx, newBrickState());
    expect(whole.calls).toEqual(parts.calls);
  });

  it("keys the still part on the bricks left, not on the ball or paddle", () => {
    const s = newBrickState();
    const moved = {
      ...s,
      paddleX: s.paddleX + 10,
      ball: { ...s.ball, x: s.ball.x + 5 },
    };
    expect(brickStillKey(moved)).toBe(brickStillKey(s));
    const broken = { ...s, bricks: s.bricks.slice(1) };
    expect(brickStillKey(broken)).not.toBe(brickStillKey(s));
  });
});
