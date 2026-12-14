import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidHero } from "./kid-heroes";
import { newPancakeState, type PancakeState } from "./logic/pancake-rush";

/**
 * The wall's Pi drops frames when curves or text are drawn fresh every frame
 * (familyhub-games-pi-performance): pancakes, plates, toppings, tickets, cooks and
 * pops are cached sprites; only the patience bars are plain rectangles.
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

function busyState(): PancakeState {
  const s = newPancakeState({ players: [0, 1, 2] });
  return {
    ...s,
    griddle: [
      { stage: "flip-me", ms: 100 },
      { stage: "done", ms: 0 },
      { stage: "burnt", ms: 0 },
    ],
    plate: { count: 3, topping: "sprinkles" },
    orders: [
      {
        id: 1,
        count: 2,
        topping: "berries",
        patienceMs: 9000,
        maxPatienceMs: 30_000,
      },
      {
        id: 2,
        count: 3,
        topping: "banana",
        patienceMs: 29_000,
        maxPatienceMs: 30_000,
      },
      {
        id: 3,
        count: 1,
        topping: "sprinkles",
        patienceMs: 20_000,
        maxPatienceMs: 30_000,
      },
    ],
    cheerMs: [200, 0, 0],
    pops: [{ id: 1, x: 80, y: 40, text: "+55", ageMs: 100 }],
  };
}

describe("Pancake Rush frame drawing on the Pi", () => {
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

  it("draws pancakes, the plate, tickets, cooks and pops as cached images", async () => {
    const { paintPancakeMoving } = await import("./pancake-rush-game");
    const frame: string[] = [];
    paintPancakeMoving(recordingContext(frame), busyState(), HEROES, false);

    expect(frame.filter((c) => FRESH_COST.includes(c))).toEqual([]);
    // 3 griddle + 3 on the plate + topping + 3 tickets + 3 cooks + 1 pop.
    expect(
      frame.filter((c) => c === "drawImage").length,
    ).toBeGreaterThanOrEqual(14);
  });

  it("does not paint the cached images again on the next frame", async () => {
    const { paintPancakeMoving } = await import("./pancake-rush-game");
    paintPancakeMoving(recordingContext([]), busyState(), HEROES, false);
    const afterFirst = spriteCalls.length;
    paintPancakeMoving(recordingContext([]), busyState(), HEROES, false);
    expect(spriteCalls.length).toBe(afterFirst);
  });
});
