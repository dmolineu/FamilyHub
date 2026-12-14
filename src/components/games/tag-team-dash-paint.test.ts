import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidHero } from "./kid-heroes";
import {
  DASH_GROUND_Y,
  type DashState,
  newDashState,
} from "./logic/tag-team-dash";

/**
 * On the wall's Pi, curved outlines drawn fresh every frame cost the most: obstacles'
 * rounded edges took Tag-Team Dash from 60 to the 30s, and the invincibility ring
 * after a swap took it to about 18 fps (measured 2026-12-13). Like the item icons,
 * these are now drawn once into small cached images and copied each frame.
 */

const CURVED = ["roundRect", "arc", "stroke", "fillText"];

/** A canvas context that records the names of the calls made on it. */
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
    "closePath",
  ]) {
    ctx[name] = () => calls.push(name);
  }
  return ctx as unknown as CanvasRenderingContext2D;
}

/** Three heroes with no pack pictures, so the plain fallback circle is drawn. */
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

/** Just after a swap, with one obstacle of each kind on screen. */
function swappedState(): DashState {
  return {
    ...newDashState(),
    invincibleMs: 4000,
    y: DASH_GROUND_Y,
    obstacles: [
      { id: 1, x: 60, w: 7.5, h: 10, kind: 0 },
      { id: 2, x: 90, w: 7.5, h: 12, kind: 1 },
      { id: 3, x: 120, w: 9.5, h: 13.5, kind: 2 },
    ],
  };
}

describe("Tag-Team Dash frame drawing on the Pi", () => {
  let spriteCalls: string[];

  beforeEach(() => {
    // Fresh module caches per test, and an off-screen canvas that can draw.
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

  it("draws obstacles, the swap ring and the fallback hero as cached images, with no curved outlines per frame", async () => {
    const { paintDashMoving } = await import("./tag-team-dash-game");
    const frame: string[] = [];
    paintDashMoving(recordingContext(frame), swappedState(), HEROES, true);

    expect(frame.filter((c) => CURVED.includes(c))).toEqual([]);
    // 3 obstacles + the ring + the hero.
    expect(
      frame.filter((c) => c === "drawImage").length,
    ).toBeGreaterThanOrEqual(5);
  });

  it("draws each cached image once, not again on the next frame", async () => {
    const { paintDashMoving } = await import("./tag-team-dash-game");
    paintDashMoving(recordingContext([]), swappedState(), HEROES, true);
    const afterFirst = spriteCalls.length;
    expect(afterFirst).toBeGreaterThan(0);

    paintDashMoving(recordingContext([]), swappedState(), HEROES, true);
    expect(spriteCalls.length).toBe(afterFirst);
  });

  it("still draws everything directly when no off-screen canvas can be made", async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(
      () => null,
    );
    const { paintDashMoving } = await import("./tag-team-dash-game");
    const frame: string[] = [];
    paintDashMoving(recordingContext(frame), swappedState(), HEROES, true);

    expect(frame.filter((c) => c === "roundRect")).toHaveLength(3);
    expect(frame).toContain("arc");
  });
});
