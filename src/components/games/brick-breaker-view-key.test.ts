import { describe, expect, it } from "vitest";
import { hockeyViewKey } from "./air-hockey-game";
import { brickViewKey } from "./brick-breaker-game";
import { fruitViewKey } from "./fruit-chop-game";
import { newBrickState } from "./logic/brick-breaker";
import { newFruitState } from "./logic/fruit-chop";

/*
 * The wall's Pi stuttered when every animation frame re-rendered the game (2026-12-09).
 * A game re-renders only when what the page shows outside the canvas changes.
 */
describe("game view keys", () => {
  it("Brick Breaker: the ball and paddle moving don't change the key", () => {
    const s = newBrickState();
    const moved = {
      ...s,
      paddleX: s.paddleX + 10,
      ball: { ...s.ball, x: s.ball.x + 3 },
    };
    expect(brickViewKey(moved)).toBe(brickViewKey(s));
  });
  it("Brick Breaker: score, lives, wall, launch and game over do", () => {
    const s = newBrickState();
    const key = brickViewKey(s);
    expect(brickViewKey({ ...s, score: s.score + 10 })).not.toBe(key);
    expect(brickViewKey({ ...s, lives: s.lives - 1 })).not.toBe(key);
    expect(brickViewKey({ ...s, level: s.level + 1 })).not.toBe(key);
    expect(brickViewKey({ ...s, over: true })).not.toBe(key);
    expect(
      brickViewKey({ ...s, ball: { ...s.ball, stuck: !s.ball.stuck } }),
    ).not.toBe(key);
    expect(brickViewKey(null)).not.toBe(key);
  });
  it("Air Hockey: only scores, the winner and the hub setting count", () => {
    const base = { scores: { left: 0, right: 0 }, winner: null, hub: false };
    const key = hockeyViewKey(base as never);
    expect(hockeyViewKey({ ...base, puck: { x: 9 } } as never)).toBe(key);
    expect(
      hockeyViewKey({ ...base, scores: { left: 1, right: 0 } } as never),
    ).not.toBe(key);
    expect(hockeyViewKey({ ...base, winner: "left" } as never)).not.toBe(key);
    expect(hockeyViewKey({ ...base, hub: true } as never)).not.toBe(key);
  });
  it("Fruit Chop: flying fruit doesn't change the key; score, seconds, combo and the end do", () => {
    const s = newFruitState();
    const key = fruitViewKey(s);
    expect(fruitViewKey({ ...s, elapsedMs: s.elapsedMs + 16 })).toBe(key);
    expect(fruitViewKey({ ...s, score: s.score + 1 })).not.toBe(key);
    expect(fruitViewKey({ ...s, elapsedMs: s.elapsedMs + 1000 })).not.toBe(key);
    expect(
      fruitViewKey({ ...s, combo: { count: 3, atMs: s.elapsedMs } } as never),
    ).not.toBe(key);
    expect(fruitViewKey({ ...s, elapsedMs: 60_000 })).not.toBe(key);
    expect(fruitViewKey(null)).not.toBe(key);
  });
});
