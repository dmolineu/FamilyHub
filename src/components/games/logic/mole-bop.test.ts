import { describe, expect, it } from "vitest";
import {
  bop,
  HOLES,
  MOLE_ROUND_MS,
  type MoleState,
  newMoleState,
  spawnEveryMs,
  stayForMs,
  tick,
} from "./mole-bop";

/** Runs the round on in 50 ms frames, like the screen does. */
function run(state: MoleState, ms: number, rng: () => number): MoleState {
  let s = state;
  for (let t = 0; t < ms; t += 50) s = tick(s, 50, rng);
  return s;
}

/** A pseudo-random sequence, so a test sees moles in many holes. */
function sequence(seed = 7): () => number {
  let x = seed;
  return () => {
    x = (x * 16807) % 2147483647;
    return x / 2147483647;
  };
}

describe("Mole Bop", () => {
  it("pops moles up over time, never two in one hole", () => {
    const rng = sequence();
    let state = newMoleState();
    for (let i = 0; i < 200; i++) {
      state = tick(state, 50, rng);
      const holes = state.moles.map((m) => m.hole);
      expect(new Set(holes).size).toBe(holes.length);
      for (const hole of holes) {
        expect(hole).toBeGreaterThanOrEqual(0);
        expect(hole).toBeLessThan(HOLES);
      }
    }
    expect(state.nextId).toBeGreaterThan(5);
  });

  it("a mole nobody bops goes back down; missing costs nothing", () => {
    let state = run(newMoleState(), 1000, () => 0.5);
    const first = state.moles[0];
    expect(first).toBeDefined();
    state = run(state, 2000, () => 0.99);
    expect(state.moles.some((m) => m.id === first.id)).toBe(false);
    expect(state.score).toBe(0);
  });

  it("a bop scores 1, a golden mole 3, and an empty hole nothing", () => {
    let state: MoleState = {
      ...newMoleState(),
      moles: [
        { id: 1, hole: 0, golden: false, upMs: 0, stayMs: 1000 },
        { id: 2, hole: 4, golden: true, upMs: 0, stayMs: 1000 },
      ],
    };
    state = bop(state, 0);
    expect(state.score).toBe(1);
    expect(state.events).toEqual(["bonk"]);
    state = bop(state, 0);
    expect(state.score).toBe(1);
    expect(state.events).toEqual([]);
    state = bop(state, 4);
    expect(state.score).toBe(4);
    expect(state.events).toEqual(["bonus"]);
    expect(state.moles).toEqual([]);
  });

  it("shows a hit for a moment where the mole was", () => {
    let state: MoleState = {
      ...newMoleState(),
      elapsedMs: 1000,
      moles: [{ id: 1, hole: 2, golden: true, upMs: 0, stayMs: 1000 }],
    };
    state = bop(state, 2);
    expect(state.hits).toEqual([{ id: 1, hole: 2, points: 3, atMs: 1000 }]);
    state = tick(state, 200, () => 0.5);
    expect(state.hits).toHaveLength(1);
    state = tick(state, 300, () => 0.5);
    expect(state.hits).toEqual([]);
  });

  it("speeds up as the round goes on", () => {
    expect(spawnEveryMs(25_000)).toBeLessThan(spawnEveryMs(0));
    expect(stayForMs(25_000)).toBeLessThan(stayForMs(0));
  });

  it("stops at thirty seconds", () => {
    expect(MOLE_ROUND_MS).toBe(30_000);
    let state = run(newMoleState(), MOLE_ROUND_MS + 3000, sequence());
    expect(state.moles).toEqual([]);
    const ids = state.nextId;
    state = run(state, 2000, sequence(3));
    expect(state.nextId).toBe(ids);
    expect(state.elapsedMs).toBe(MOLE_ROUND_MS);
  });
});
