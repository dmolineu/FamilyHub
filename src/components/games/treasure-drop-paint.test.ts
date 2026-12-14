import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { KidHero } from "./kid-heroes";
import { type DropState, newDropState } from "./logic/treasure-drop";

/**
 * In Sibling Vs, each hero's score label (a rounded box with text) was drawn fresh
 * every frame and held Treasure Drop at 38 fps on the wall's Pi; Team Co-op, without
 * the labels, ran at 60 (measured 2026-12-13). Each label is now a cached image,
 * redrawn only when that hero's score changes.
 */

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
    "ellipse",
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
  ]) {
    ctx[name] = () => calls.push(name);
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

function vsState(): DropState {
  return newDropState({ activeSlots: [0, 1, 2], mode: "vs" });
}

describe("Treasure Drop Sibling Vs labels on the Pi", () => {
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

  it("copies each score label as a cached image instead of drawing box and text per frame", async () => {
    const { paintDropMoving } = await import("./treasure-drop-game");
    const frame: string[] = [];
    paintDropMoving(recordingContext(frame), vsState(), HEROES, true);

    expect(frame.filter((c) => c === "roundRect" || c === "fillText")).toEqual(
      [],
    );
  });

  it("redraws a label only when that hero's score changes", async () => {
    const { paintDropMoving } = await import("./treasure-drop-game");
    const s = vsState();
    paintDropMoving(recordingContext([]), s, HEROES, true);
    // Only a label's box is a rounded rectangle (the hero badges are circles).
    const labelsDrawn = () =>
      spriteCalls.filter((c) => c === "roundRect").length;
    expect(labelsDrawn()).toBe(3);

    paintDropMoving(recordingContext([]), s, HEROES, true);
    expect(labelsDrawn()).toBe(3);

    const scored = {
      ...s,
      catchers: s.catchers.map((c, i) => (i === 1 ? { ...c, score: 20 } : c)),
    };
    paintDropMoving(recordingContext([]), scored, HEROES, true);
    expect(labelsDrawn()).toBe(4);
  });

  it("still draws the labels directly when no off-screen canvas can be made", async () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(
      () => null,
    );
    const { paintDropMoving } = await import("./treasure-drop-game");
    const frame: string[] = [];
    paintDropMoving(recordingContext(frame), vsState(), HEROES, true);

    expect(frame.filter((c) => c === "roundRect")).toHaveLength(3);
  });
});
