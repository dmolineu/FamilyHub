import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidHero } from "./kid-heroes";
import {
  type BridgeState,
  holdPad,
  newBridgeState,
  tickBridge,
} from "./logic/rainbow-bridge";

/**
 * The wall's Pi drops frames when curves or text are drawn fresh every frame
 * (familyhub-games-pi-performance): the path is plain rectangles, and the hero, the
 * gap owners' faces and the pops are cached sprites.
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

function busyState(): BridgeState {
  let s = holdPad(newBridgeState({ players: [0, 1, 2] }), 1, true);
  s = tickBridge(s, 50, () => 0.5);
  return {
    ...s,
    pops: [{ id: 1, x: 40, y: 40, text: "+10", ageMs: 100 }],
  };
}

describe("Rainbow Bridge frame drawing on the Pi", () => {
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

  it("draws the path as plain rectangles and the faces, hero and pops as cached images", async () => {
    const { paintBridgeMoving } = await import("./rainbow-bridge-game");
    const frame: string[] = [];
    paintBridgeMoving(recordingContext(frame), busyState(), HEROES, false);

    expect(frame.filter((c) => FRESH_COST.includes(c))).toEqual([]);
    // The hero + at least 2 gap owners' faces + 1 pop.
    expect(
      frame.filter((c) => c === "drawImage").length,
    ).toBeGreaterThanOrEqual(4);
  });

  it("does not paint the cached images again on the next frame", async () => {
    const { paintBridgeMoving } = await import("./rainbow-bridge-game");
    paintBridgeMoving(recordingContext([]), busyState(), HEROES, false);
    const afterFirst = spriteCalls.length;
    paintBridgeMoving(recordingContext([]), busyState(), HEROES, false);
    expect(spriteCalls.length).toBe(afterFirst);
  });
});
