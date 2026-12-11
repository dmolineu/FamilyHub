import { describe, expect, it } from "vitest";
import {
  aim,
  HOCKEY_WORLD,
  type HockeyState,
  HUB_SPEED,
  MALLET_R,
  newHockeyState,
  STILL_MS,
  tick,
  WIN_SCORE,
} from "./air-hockey";

const MID = HOCKEY_WORLD.w / 2;

function withPuck(
  state: HockeyState,
  x: number,
  y: number,
  vx = 0,
  vy = 0,
): HockeyState {
  return { ...state, puck: { x, y, vx, vy }, pauseMs: 0 };
}

function withMallet(
  state: HockeyState,
  side: "left" | "right",
  x: number,
  y: number,
): HockeyState {
  return { ...state, [side]: { x, y, vx: 0, vy: 0, tx: x, ty: y } };
}

describe("Air Hockey", () => {
  it("keeps each mallet on its own half and on the table", () => {
    let s = newHockeyState(false);
    s = aim(s, "left", { x: 150, y: -10 });
    s = aim(s, "right", { x: 5, y: 200 });
    s = tick(s, 16);
    expect(s.left.x).toBe(MID - MALLET_R);
    expect(s.left.y).toBe(MALLET_R);
    expect(s.right.x).toBe(MID + MALLET_R);
    expect(s.right.y).toBe(HOCKEY_WORLD.h - MALLET_R);
  });

  it("a moving mallet sends the puck off in the direction of the hit", () => {
    let s = withPuck(newHockeyState(false), 60, 45);
    s = withMallet(s, "left", 45, 45);
    s = aim(s, "left", { x: 52, y: 45 });
    s = tick(s, 16);
    expect(s.puck.vx).toBeGreaterThan(0);
    expect(Math.abs(s.puck.vy)).toBeLessThan(0.01);
    expect(s.events).toContain("bounce");
  });

  it("a fast sweep can't pass through the puck", () => {
    let s = withPuck(newHockeyState(false), 50, 45);
    s = withMallet(s, "left", 20, 45);
    s = aim(s, "left", { x: 73, y: 45 });
    s = tick(s, 16);
    expect(s.puck.vx).toBeGreaterThan(0);
    expect(s.puck.x).toBeGreaterThan(s.left.x);
  });

  it("a fast puck can't pass through a mallet", () => {
    let s = withPuck(newHockeyState(false), 40, 45, -0.6, 0);
    s = withMallet(s, "left", 15, 45);
    s = tick(s, 50);
    expect(s.puck.vx).toBeGreaterThan(0);
    expect(s.puck.x).toBeGreaterThan(s.left.x);
  });

  it("bounces off the sides, and off the ends beside the goals", () => {
    let s = withPuck(newHockeyState(false), 80, 5, 0, -0.1);
    s = tick(s, 50);
    expect(s.puck.vy).toBeGreaterThan(0);

    s = withPuck(newHockeyState(false), 6, 10, -0.1, 0);
    s = tick(s, 50);
    expect(s.puck.vx).toBeGreaterThan(0);
    expect(s.scores).toEqual({ left: 0, right: 0 });
  });

  it("a puck into the left goal scores for the right; the left serves after a pause", () => {
    let s = withPuck(newHockeyState(false), 5, 45, -0.2, 0);
    s = tick(s, 50);
    expect(s.scores).toEqual({ left: 0, right: 1 });
    expect(s.events).toContain("goal");
    expect(s.puck.x).toBeLessThan(MID);
    expect(s.puck.vx).toBe(0);
    const served = s.puck;
    s = tick(s, 100);
    expect(s.puck).toEqual(served);
    expect(s.pauseMs).toBeGreaterThan(0);
  });

  it("the first to seven wins, and play stops", () => {
    let s: HockeyState = {
      ...withPuck(newHockeyState(false), 155, 45, 0.2, 0),
      scores: { left: WIN_SCORE - 1, right: 3 },
    };
    s = tick(s, 50);
    expect(s.scores.left).toBe(WIN_SCORE);
    expect(s.winner).toBe("left");
    const after = tick(aim(s, "left", { x: 10, y: 10 }), 500);
    expect(after.left).toEqual(s.left);
    expect(after.puck).toEqual(s.puck);
  });

  it("the hub's mallet goes for a puck on its side, at a fair speed, and stays on its half", () => {
    let s = withPuck(newHockeyState(true), 110, 20);
    const start = { x: s.right.x, y: s.right.y };
    s = tick(s, 50);
    const moved = Math.hypot(s.right.x - start.x, s.right.y - start.y);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(HUB_SPEED * 50 + 1e-9);
    for (let i = 0; i < 100; i++) s = tick(s, 16);
    expect(s.right.x).toBeGreaterThanOrEqual(MID + MALLET_R);

    // Without the hub, nobody moves the right mallet.
    let two = withPuck(newHockeyState(false), 110, 20);
    const still = two.right;
    two = tick(two, 50);
    expect(two.right.x).toBe(still.x);
    expect(two.right.y).toBe(still.y);
  });
  describe("a puck stuck in a corner (seen on the wall, 2026-12-10)", () => {
    const run = (state: HockeyState, ms: number) => {
      let s = state;
      for (let t = 0; t < ms; t += 16) s = tick(s, 16);
      return s;
    };

    it("the hub doesn't pin it: a puck it can't get behind is served again", () => {
      // Top-right corner of the hub's half, where it can't get behind the puck.
      const s = run(
        withPuck(newHockeyState(true), HOCKEY_WORLD.w - 4.5, 4.5),
        STILL_MS + 1500,
      );
      expect(s.puck.x).toBeLessThan(HOCKEY_WORLD.w - 20);
      expect(s.puck.y).toBeGreaterThan(15);
      expect(s.scores).toEqual({ left: 0, right: 0 });
    });

    it("a still puck is served again from the middle of its own half, with no point", () => {
      let s = withPuck(newHockeyState(false), 4.5, HOCKEY_WORLD.h - 4.5);
      s = withMallet(s, "left", 30, 20);
      s = run(s, STILL_MS + 100);
      expect(s.puck).toMatchObject({ x: MID - 20, y: HOCKEY_WORLD.h / 2 });
      expect(s.scores).toEqual({ left: 0, right: 0 });
    });

    it("a puck that is still moving is left alone", () => {
      let s = withPuck(newHockeyState(false), 30, 45, 0.02, 0);
      s = withMallet(s, "left", 10, 10);
      s = withMallet(s, "right", 150, 80);
      s = run(s, STILL_MS + 100);
      expect(s.puck.x).toBeGreaterThan(50);
    });
  });
});
