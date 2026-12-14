import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidHero } from "./kid-heroes";
import { type GardenState, newGardenState } from "./logic/garden-grow";

/**
 * The wall's Pi drops frames when curves or text are drawn fresh every frame
 * (familyhub-games-pi-performance): plants at every stage, weeds, water drops,
 * gardeners and pops are cached sprites.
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

function busyState(): GardenState {
  const s = newGardenState({ players: [0, 1, 2] });
  const plots = s.plots.map((p, i) => {
    if (i % 4 === 0) return { ...p, kind: "weed" as const };
    if (i % 4 === 1)
      return { ...p, kind: "plant" as const, stage: 0, thirsty: true };
    if (i % 4 === 2)
      return { ...p, kind: "plant" as const, stage: 2, growMs: 900 };
    return { ...p, kind: "plant" as const, stage: 3 };
  });
  return {
    ...s,
    plots,
    cheerMs: [300, 0, 0],
    pops: [{ id: 1, x: 40, y: 30, text: "BLOOM +30", ageMs: 100 }],
  };
}

describe("Garden Grow frame drawing on the Pi", () => {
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

  it("draws plants, weeds, drops, gardeners and pops as cached images", async () => {
    const { paintGardenMoving } = await import("./garden-grow-game");
    const frame: string[] = [];
    paintGardenMoving(recordingContext(frame), busyState(), HEROES, false);

    expect(frame.filter((c) => FRESH_COST.includes(c))).toEqual([]);
    // 12 plots (+3 drops) + 3 gardeners + 1 pop.
    expect(
      frame.filter((c) => c === "drawImage").length,
    ).toBeGreaterThanOrEqual(16);
  });

  it("does not paint the cached images again on the next frame", async () => {
    const { paintGardenMoving } = await import("./garden-grow-game");
    paintGardenMoving(recordingContext([]), busyState(), HEROES, false);
    const afterFirst = spriteCalls.length;
    paintGardenMoving(recordingContext([]), busyState(), HEROES, false);
    expect(spriteCalls.length).toBe(afterFirst);
  });
});
