import { describe, expect, it } from "vitest";
import {
  BOMB_PENALTY,
  endStroke,
  FRUIT_ROUND_MS,
  FRUIT_WORLD,
  type Fruit,
  type FruitState,
  newFruitState,
  slice,
  tick,
} from "./fruit-chop";

function fruit(id: number, x: number, y: number, bomb = false): Fruit {
  return { id, kind: 0, x, y, vx: 0, vy: 0, r: 6, bomb, angle: 0, spin: 0 };
}

function withFruit(...fruits: Fruit[]): FruitState {
  return { ...newFruitState(), fruits, nextId: 100 };
}

/** A swipe from a to b over `ms` milliseconds. */
const swipe = (
  s: FruitState,
  a: [number, number],
  b: [number, number],
  ms = 20,
  finger = 1,
) => slice(s, { x: a[0], y: a[1] }, { x: b[0], y: b[1] }, ms, finger);

describe("Fruit Chop", () => {
  it("throws fruit up from below the screen, and gravity brings it back down", () => {
    let state = newFruitState();
    let launched: Fruit | undefined;
    for (let t = 0; t < 3000 && !launched; t += 20) {
      state = tick(state, 20, () => 0.5);
      launched = state.fruits[0];
    }
    expect(launched).toBeDefined();
    expect(launched?.vy).toBeLessThan(0);
    const id = launched?.id;
    let highest = Number.POSITIVE_INFINITY;
    for (let t = 0; t < 6000; t += 20) {
      state = tick(state, 20, () => 0.99);
      const f = state.fruits.find((x) => x.id === id);
      if (f) highest = Math.min(highest, f.y);
    }
    expect(highest).toBeLessThan(FRUIT_WORLD.h * 0.6);
    expect(state.fruits.some((x) => x.id === id)).toBe(false);
  });

  it("a fast swipe slices fruit it passes over, even far from both ends", () => {
    let state = withFruit(fruit(1, 80, 45));
    state = swipe(state, [10, 45], [150, 46]);
    expect(state.fruits).toEqual([]);
    expect(state.score).toBe(1);
    expect(state.events).toEqual(["slice"]);
    expect(state.pieces.length).toBe(2);
  });

  it("a finger resting or dragging slowly slices nothing", () => {
    let state = withFruit(fruit(1, 80, 45));
    state = swipe(state, [78, 45], [80, 45], 400);
    expect(state.fruits).toHaveLength(1);
    expect(state.score).toBe(0);
  });

  it("a bomb costs points, never below zero", () => {
    let state = { ...withFruit(fruit(1, 80, 45, true)), score: 4 };
    state = swipe(state, [10, 45], [150, 45]);
    expect(state.score).toBe(0);
    expect(state.events).toEqual(["bomb"]);
    state = {
      ...withFruit(fruit(2, 80, 45, true)),
      score: BOMB_PENALTY + 5,
    };
    state = swipe(state, [10, 45], [150, 45]);
    expect(state.score).toBe(5);
  });

  it("three or more in one swipe earns a bonus when the finger lifts", () => {
    let state = withFruit(
      fruit(1, 40, 45),
      fruit(2, 80, 45),
      fruit(3, 120, 45),
    );
    state = swipe(state, [10, 45], [70, 45]);
    state = swipe(state, [70, 45], [150, 45]);
    expect(state.score).toBe(3);
    state = endStroke(state, 1);
    expect(state.score).toBe(6);
    expect(state.events).toEqual(["bonus"]);
    expect(state.combo).toEqual({ count: 3, atMs: state.elapsedMs });
  });

  it("each finger is its own blade", () => {
    let state = withFruit(
      fruit(1, 40, 20),
      fruit(2, 80, 20),
      fruit(3, 40, 70),
      fruit(4, 80, 70),
    );
    state = swipe(state, [10, 20], [150, 20], 20, 1);
    state = swipe(state, [10, 70], [150, 70], 20, 2);
    expect(state.score).toBe(4);
    // Two cuts each: neither finger made three.
    state = endStroke(state, 1);
    state = endStroke(state, 2);
    expect(state.score).toBe(4);
  });

  it("a piece of fruit can't be sliced twice", () => {
    let state = withFruit(fruit(1, 80, 45));
    state = swipe(state, [10, 45], [150, 45]);
    state = swipe(state, [150, 45], [10, 45]);
    expect(state.score).toBe(1);
  });

  it("no bombs in the first five seconds", () => {
    let state = newFruitState();
    for (let t = 0; t < 4900; t += 20) {
      state = tick(state, 20, () => 0.01);
      expect(state.fruits.some((f) => f.bomb)).toBe(false);
    }
  });

  it("a round lasts sixty seconds, then nothing more is thrown", () => {
    expect(FRUIT_ROUND_MS).toBe(60_000);
    let state = { ...newFruitState(), elapsedMs: FRUIT_ROUND_MS - 10 };
    state = tick(state, 50, () => 0.5);
    expect(state.elapsedMs).toBe(FRUIT_ROUND_MS);
    const ids = state.nextId;
    for (let t = 0; t < 5000; t += 50) state = tick(state, 50, () => 0.5);
    expect(state.nextId).toBe(ids);
  });
});
