import { describe, expect, it } from "vitest";
import { BUBBLE_ROUND_MS, newBubble, pop, tick } from "./bubble-pop";

describe("Bubble Pop", () => {
  it("adds bubbles over time inside the play area and floats them away", () => {
    let state = { bubbles: [], score: 0, elapsedMs: 0, nextId: 1 };
    state = tick(state, 1000, () => 0.5);
    expect(state.bubbles.length).toBeGreaterThan(0);
    for (const b of state.bubbles) {
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x).toBeLessThanOrEqual(100);
    }
    const id = state.bubbles[0].id;
    state = tick(state, 20_000, () => 0.5);
    expect(state.bubbles.some((b) => b.id === id)).toBe(false);
  });

  it("scores a popped bubble once; smaller bubbles score more", () => {
    const small = newBubble(1, () => 0);
    const big = newBubble(2, () => 0.999);
    let state = { bubbles: [small, big], score: 0, elapsedMs: 0, nextId: 3 };
    state = pop(state, small.id);
    state = pop(state, small.id);
    const afterSmall = state.score;
    state = pop(state, big.id);
    expect(afterSmall).toBeGreaterThan(state.score - afterSmall);
    expect(state.bubbles).toHaveLength(0);
  });

  it("a round lasts thirty seconds", () => {
    expect(BUBBLE_ROUND_MS).toBe(30_000);
  });
});
