import { describe, expect, it } from "vitest";
import {
  BRIDGE_FALL_MS,
  BRIDGE_JUICE_MS,
  BRIDGE_READY_MS,
  BRIDGE_WORLD,
  type BridgeSegment,
  type BridgeState,
  holdPad,
  newBridgeState,
  plankUp,
  tickBridge,
} from "./rainbow-bridge";

const mid = () => 0.5;

/** A course of ground, one gap owned by player index `owner`, then ground. */
function oneGap(s: BridgeState, owner: number): BridgeState {
  const segments: BridgeSegment[] = [
    { id: 1, x0: -50, x1: 50, kind: "ground", owner: 0 },
    { id: 2, x0: 50, x1: 62, kind: "gap", owner },
    { id: 3, x0: 62, x1: 400, kind: "ground", owner: 0 },
  ];
  return { ...s, heroX: 40, segments, courseEnd: 400, nextSegId: 4 };
}

/** Walks the hero on in 50 ms steps for `ms`. */
function walk(s: BridgeState, ms: number): BridgeState {
  let out = s;
  for (let t = 0; t < ms; t += 50) out = tickBridge(out, 50, mid);
  return out;
}

describe("rainbow-bridge logic", () => {
  it("starts on solid ground with 3 hearts and full pads, one per picked kid", () => {
    expect(BRIDGE_WORLD).toEqual({ w: 160, h: 90 });
    const s = newBridgeState({ players: [2, 0] });
    expect(s.players).toEqual([0, 2]);
    expect(s.hearts).toBe(3);
    expect(s.held).toEqual([false, false]);
    expect(s.juice).toEqual([BRIDGE_JUICE_MS, BRIDGE_JUICE_MS]);
    const under = s.segments.find((g) => g.x0 <= s.heroX && s.heroX < g.x1);
    expect(under?.kind).toBe("ground");
    expect(newBridgeState({ players: [] }).players).toEqual([0]);
  });

  it("the gaps take turns between the kids who are playing", () => {
    const s = walk(newBridgeState({ players: [0, 1, 2] }), 100);
    const owners = s.segments
      .filter((g) => g.kind === "gap")
      .map((g) => g.owner);
    expect(owners.length).toBeGreaterThanOrEqual(3);
    expect(owners.slice(0, 3)).toEqual([0, 1, 2]);
  });

  it("a plank is up only while its owner holds their pad", () => {
    let s = oneGap(newBridgeState({ players: [0, 1] }), 1);
    const gap = s.segments[1];
    expect(plankUp(s, gap)).toBe(false);
    s = holdPad(s, 0, true);
    expect(plankUp(s, gap)).toBe(false);
    s = holdPad(s, 1, true);
    expect(plankUp(s, gap)).toBe(true);
    s = holdPad(s, 1, false);
    expect(plankUp(s, gap)).toBe(false);
  });

  it("crossing on a held plank scores 10 and keeps all hearts", () => {
    let s = holdPad(oneGap(newBridgeState({ players: [0, 1] }), 1), 1, true);
    s = walk(s, 2500);
    expect(s.heroX).toBeGreaterThan(62);
    expect(s.hearts).toBe(3);
    expect(s.score).toBe(10);
    expect(s.crossed).toBe(1);
    expect(s.events).toBeDefined();
  });

  it("with no plank the hero falls, loses a heart, then tries again from before the gap", () => {
    let s = oneGap(newBridgeState({ players: [0, 1] }), 1);
    s = walk(s, 1200);
    expect(s.fallMs).toBeGreaterThan(0);
    const xWhenFalling = s.heroX;
    s = walk(s, BRIDGE_FALL_MS);
    expect(s.hearts).toBe(2);
    expect(s.fallMs).toBe(0);
    expect(s.heroX).toBeLessThan(50);
    expect(s.readyMs).toBeGreaterThan(0);
    // Waiting to go again: standing still.
    const x = s.heroX;
    s = tickBridge(s, 100, mid);
    expect(s.heroX).toBe(x);
    expect(xWhenFalling).toBeGreaterThan(50);
    s = walk(s, BRIDGE_READY_MS);
    expect(s.heroX).toBeGreaterThan(x);
  });

  it("a pad's rainbow juice drains while held and refills when let go; empty drops the plank", () => {
    let s = holdPad(oneGap(newBridgeState({ players: [0, 1] }), 1), 1, true);
    s = { ...s, heroX: -40 };
    s = tickBridge(s, 1000, mid);
    expect(s.juice[1]).toBe(BRIDGE_JUICE_MS - 1000);
    expect(s.juice[0]).toBe(BRIDGE_JUICE_MS);
    s = tickBridge(s, BRIDGE_JUICE_MS, mid);
    expect(s.juice[1]).toBe(0);
    expect(plankUp(s, s.segments[1])).toBe(false);
    s = holdPad(s, 1, false);
    s = tickBridge(s, 1000, mid);
    expect(s.juice[1]).toBeGreaterThan(0);
    expect(s.juice[1]).toBeLessThan(1000);
  });

  it("every 5 crossings in a row earns a 25-point streak bonus", () => {
    let s = holdPad(oneGap(newBridgeState({ players: [0] }), 0), 0, true);
    s = { ...s, streak: 4, score: 40 };
    s = walk(s, 2500);
    expect(s.streak).toBe(5);
    expect(s.score).toBe(40 + 10 + 25);
  });

  it("the game ends when the last heart is gone, and then nothing moves", () => {
    let s = { ...oneGap(newBridgeState({ players: [0] }), 0), hearts: 1 };
    s = walk(s, 1200 + BRIDGE_FALL_MS);
    expect(s.hearts).toBe(0);
    expect(s.over).toBe(true);
    const after = tickBridge(s, 1000, mid);
    expect(after.heroX).toBe(s.heroX);
    expect(holdPad(s, 0, true).held[0]).toBe(false);
  });

  it("refills every pad's rainbow juice when the hero respawns after a fall", () => {
    let s = {
      ...oneGap(newBridgeState({ players: [0, 1] }), 0),
      juice: [0, 400],
    };
    s = walk(s, 1200 + BRIDGE_FALL_MS);
    expect(s.hearts).toBe(2);
    expect(s.juice).toEqual([BRIDGE_JUICE_MS, BRIDGE_JUICE_MS]);
  });

  it("walks faster the longer the team keeps going", () => {
    const early = tickBridge(newBridgeState({ players: [0] }), 100, mid);
    const lateStart = {
      ...newBridgeState({ players: [0] }),
      elapsedMs: 120_000,
    };
    const late = tickBridge(lateStart, 100, mid);
    expect(late.heroX - lateStart.heroX).toBeGreaterThan(
      early.heroX - 0 - newBridgeState().heroX,
    );
  });
});
