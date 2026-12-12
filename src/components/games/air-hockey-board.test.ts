import { describe, expect, it } from "vitest";
import { paintHockeyMoving, paintHockeyStill } from "./air-hockey-game";
import { MALLET_R, newHockeyState, PUCK_R } from "./logic/air-hockey";

/** A canvas context that records what is drawn, in order. */
function recordingContext() {
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
  };
  for (const name of [
    "fillRect",
    "beginPath",
    "fill",
    "arc",
    "moveTo",
    "lineTo",
    "stroke",
  ]) {
    ctx[name] = (...args: unknown[]) => calls.push({ name, args });
  }
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}

const radii = (calls: Array<{ name: string; args: unknown[] }>) =>
  calls.filter((c) => c.name === "arc").map((c) => c.args[2]);

describe("Air Hockey drawing in two layers", () => {
  // Like Brick Breaker (2026-12-11): the rink is drawn once and copied each frame, so the
  // wall's Pi only draws the puck and mallets.
  it("draws the rink as the still part, with no puck or mallets", () => {
    const { ctx, calls } = recordingContext();
    paintHockeyStill(ctx);
    expect(calls[0].name).toBe("fillRect");
    expect(radii(calls)).not.toContain(PUCK_R);
    expect(radii(calls)).not.toContain(MALLET_R);
  });

  it("draws only the puck and both mallets as the moving part", () => {
    const { ctx, calls } = recordingContext();
    paintHockeyMoving(ctx, newHockeyState(false));
    expect(
      calls.some((c) => c.name === "fillRect" || c.name === "stroke"),
    ).toBe(false);
    expect(radii(calls).filter((r) => r === PUCK_R)).toHaveLength(1);
    expect(radii(calls).filter((r) => r === MALLET_R)).toHaveLength(2);
  });
});
