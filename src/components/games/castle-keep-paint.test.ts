import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidHero } from "./kid-heroes";
import { type KeepState, newKeepState } from "./logic/castle-keep";

/**
 * The wall's Pi drops frames when curves or text are drawn fresh every frame
 * (familyhub-games-pi-performance): Castle Keep's invaders, gem, heroes and pops are
 * cached sprites copied each frame.
 */
const FRESH_COST = ["roundRect", "arc", "ellipse", "stroke", "fillText"];

function recordingContext(calls: string[]) {
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
  };
  for (const name of [
    "fillRect",
    "beginPath",
    "roundRect",
    "fill",
    "arc",
    "ellipse",
    "stroke",
    "save",
    "restore",
    "translate",
    "rotate",
    "scale",
    "drawImage",
    "fillText",
    "moveTo",
    "lineTo",
    "quadraticCurveTo",
    "closePath",
    "setLineDash",
    "createLinearGradient",
  ]) {
    ctx[name] = () => {
      calls.push(name);
      return { addColorStop() {} };
    };
  }
  return ctx as unknown as CanvasRenderingContext2D;
}

const HEROES = [0, 1, 2].map(
  (slot): KidHero => ({
    slot: slot as 0 | 1 | 2,
    memberId: null,
    name: ["Ann", "Bo", "Cy"][slot],
    colorHex: "#123456",
    powerLabel: "",
    itemLabel: "",
    portraitSrc: null,
    poses: { run: null, jump: null, oops: null },
  }),
) as [KidHero, KidHero, KidHero];

function busyState(): KeepState {
  const s = newKeepState({ players: [0, 1, 2] });
  return {
    ...s,
    invaders: [
      { id: 1, lane: 0, x: 20, y: 30, speed: 8 },
      { id: 2, lane: 1, x: 80, y: 40, speed: 8 },
      { id: 3, lane: 2, x: 140, y: 50, speed: 8 },
    ],
    gem: { id: 9, kind: "shield", x: 80, y: 25, ageMs: 500 },
    powerKind: "slow",
    powerMs: 3000,
    hitMs: [300, 0, 0],
    cheerMs: [0, 200, 0],
    pops: [{ id: 10, x: 40, y: 30, text: "+10", ageMs: 100 }],
  };
}

describe("Castle Keep frame drawing on the Pi", () => {
  let spriteCalls: string[];

  beforeEach(() => {
    vi.resetModules();
    spriteCalls = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        recordingContext(spriteCalls) as unknown as ReturnType<
          HTMLCanvasElement["getContext"]
        >,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("draws invaders, the gem, the heroes and pops as cached images", async () => {
    const { paintKeepMoving } = await import("./castle-keep-game");
    const frame: string[] = [];
    paintKeepMoving(recordingContext(frame), busyState(), HEROES, false);

    expect(frame.filter((c) => FRESH_COST.includes(c))).toEqual([]);
    // 3 invaders + gem + 3 heroes + 1 pop.
    expect(
      frame.filter((c) => c === "drawImage").length,
    ).toBeGreaterThanOrEqual(8);
  });

  it("does not paint the cached images again on the next frame", async () => {
    const { paintKeepMoving } = await import("./castle-keep-game");
    paintKeepMoving(recordingContext([]), busyState(), HEROES, false);
    const afterFirst = spriteCalls.length;
    paintKeepMoving(recordingContext([]), busyState(), HEROES, false);
    expect(spriteCalls.length).toBe(afterFirst);
  });
});
