import { describe, expect, it } from "vitest";
import {
  BALL_R,
  BASE_SPEED,
  BRICK_WORLD,
  type BrickState,
  LEVEL_BONUS,
  launch,
  movePaddle,
  newBrickState,
  PADDLE_W,
  PADDLE_Y,
  speedFor,
  tick,
} from "./brick-breaker";

/** A ball in flight at a given place and velocity, on an otherwise fresh board. */
function flying(
  state: BrickState,
  x: number,
  y: number,
  vx: number,
  vy: number,
): BrickState {
  return { ...state, ball: { x, y, vx, vy, stuck: false } };
}

const speed = (s: BrickState) => Math.hypot(s.ball.vx, s.ball.vy);

describe("Brick Breaker", () => {
  it("keeps the paddle on the table", () => {
    const s = newBrickState();
    expect(movePaddle(s, -50).paddleX).toBe(PADDLE_W / 2);
    expect(movePaddle(s, 500).paddleX).toBe(BRICK_WORLD.w - PADDLE_W / 2);
  });

  it("the ball rides on the paddle until launched, then goes up", () => {
    let s = movePaddle(newBrickState(), 30);
    expect(s.ball.stuck).toBe(true);
    expect(s.ball.x).toBe(30);
    s = tick(s, 500);
    expect(s.ball.y).toBeLessThan(PADDLE_Y);
    s = launch(s, () => 0.5);
    expect(s.ball.stuck).toBe(false);
    expect(s.ball.vy).toBeLessThan(0);
    expect(speed(s)).toBeCloseTo(BASE_SPEED);
  });

  it("bounces off the side walls and the top", () => {
    let s = flying({ ...newBrickState(), bricks: [] }, 2, 40, -0.06, 0);
    s = tick(s, 50);
    expect(s.ball.vx).toBeGreaterThan(0);
    expect(s.ball.x).toBeGreaterThanOrEqual(BALL_R);

    s = flying({ ...newBrickState(), bricks: [] }, 50, 2, 0, -0.06);
    s = tick(s, 50);
    expect(s.ball.vy).toBeGreaterThan(0);
    expect(s.events).toContain("bounce");
  });

  it("can't pass through a brick, however fast and however long the frame", () => {
    const board = newBrickState();
    const brick = board.bricks.find((b) => b.row === board.rows - 1);
    expect(brick).toBeDefined();
    if (!brick) return;
    const x = brick.x + brick.w / 2;
    // Twice the fastest ball, in a 50 ms frame: 10 units, about three bricks deep.
    let s = flying(board, x, brick.y + brick.h + 3, 0, -0.2);
    s = tick(s, 50);
    expect(s.bricks.some((b) => b.id === brick.id)).toBe(false);
    expect(s.ball.vy).toBeGreaterThan(0);
    expect(s.bricks).toHaveLength(board.bricks.length - 1);
    expect(s.events).toContain("brick");
  });

  it("can't pass through the paddle either", () => {
    let s = movePaddle({ ...newBrickState(), bricks: [] }, 50);
    s = flying(s, 50, PADDLE_Y - 4, 0, 0.2);
    s = tick(s, 50);
    expect(s.ball.vy).toBeLessThan(0);
    expect(s.ball.y).toBeLessThan(PADDLE_Y);
  });

  it("where the ball meets the paddle steers it", () => {
    const base = movePaddle({ ...newBrickState(), bricks: [] }, 50);
    const right = tick(flying(base, 57, PADDLE_Y - 2, 0, 0.06), 50);
    const left = tick(flying(base, 43, PADDLE_Y - 2, 0, 0.06), 50);
    expect(right.ball.vx).toBeGreaterThan(0);
    expect(left.ball.vx).toBeLessThan(0);
    expect(speed(right)).toBeCloseTo(BASE_SPEED);
  });

  it("a missed ball costs a life and comes back on the paddle; the third ends the game", () => {
    let s = movePaddle(
      { ...newBrickState(), bricks: newBrickState().bricks },
      10,
    );
    for (let life = 3; life >= 1; life--) {
      expect(s.lives).toBe(life);
      s = flying(s, 90, BRICK_WORLD.h - 1, 0, 0.06);
      s = tick(s, 50);
      expect(s.events).toContain("lose");
    }
    expect(s.lives).toBe(0);
    expect(s.over).toBe(true);
    const frozen = tick(
      launch(s, () => 0.5),
      500,
    );
    expect(frozen.ball).toEqual(s.ball);
  });

  it("higher rows are worth more", () => {
    const board = newBrickState();
    const top = board.bricks.find((b) => b.row === 0);
    const bottom = board.bricks.find((b) => b.row === board.rows - 1);
    if (!top || !bottom) throw new Error("no bricks");
    const hit = (b: typeof top) =>
      tick(
        flying(
          { ...board, bricks: [b] },
          b.x + b.w / 2,
          b.y + b.h + 1.5,
          0,
          -0.06,
        ),
        50,
      ).score;
    expect(hit(top)).toBeGreaterThan(hit(bottom));
  });

  it("clearing the wall builds the next one, with a bonus and a faster ball", () => {
    const board = newBrickState();
    const last = board.bricks[0];
    let s = flying(
      { ...board, bricks: [last] },
      last.x + last.w / 2,
      last.y + last.h + 1.5,
      0,
      -0.06,
    );
    const before = s.score;
    s = tick(s, 50);
    expect(s.level).toBe(2);
    expect(s.bricks.length).toBe(board.bricks.length);
    expect(s.score).toBeGreaterThanOrEqual(before + LEVEL_BONUS);
    expect(s.ball.stuck).toBe(true);
    expect(speedFor(2)).toBeGreaterThan(speedFor(1));
    expect(s.events).toContain("bonus");
  });
});
