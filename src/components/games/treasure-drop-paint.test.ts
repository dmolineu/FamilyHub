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

/** A canvas context that records each call with its arguments. */
function argsContext(calls: Array<[string, number[]]>) {
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    font: "",
    textAlign: "",
    textBaseline: "",
    createLinearGradient: () => ({ addColorStop: () => {} }),
  };
  for (const name of [
    "fillRect",
    "beginPath",
    "moveTo",
    "lineTo",
    "quadraticCurveTo",
    "closePath",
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
    ctx[name] = (...args: unknown[]) =>
      calls.push([name, args.filter((a) => typeof a === "number")]);
  }
  return ctx as unknown as CanvasRenderingContext2D;
}

describe("Treasure Drop lanes and facing", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("paints a thin divider between each pair of lanes on the still layer", async () => {
    const { paintDropStill } = await import("./treasure-drop-game");
    const { laneDividers } = await import("./logic/treasure-drop");
    const dividerXs = (lanes: number) => {
      const calls: Array<[string, number[]]> = [];
      paintDropStill(argsContext(calls), false, lanes);
      return calls
        .filter(([name, a]) => name === "fillRect" && a[2] < 1.5)
        .map(([, a]) => a[0] + a[2] / 2);
    };
    expect(dividerXs(1)).toEqual([]);
    const three = dividerXs(3);
    expect(three).toHaveLength(2);
    laneDividers(3).forEach((x, i) => {
      expect(three[i]).toBeCloseTo(x, 5);
    });
  });

  it("mirrors a hero's picture while they slide left, and only then", async () => {
    vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(
      true,
    );
    vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(
      64,
    );
    const { paintDropMoving } = await import("./treasure-drop-game");
    const { moveCatcher } = await import("./logic/treasure-drop");
    const pictured = HEROES.map((h) => ({
      ...h,
      poses: { run: `run-${h.slot}.png`, jump: null, oops: null },
    })) as unknown as [KidHero, KidHero, KidHero];
    const coop = newDropState({ activeSlots: [0, 1], mode: "coop" });
    const mirrors = (s: DropState) => {
      const calls: Array<[string, number[]]> = [];
      paintDropMoving(argsContext(calls), s, pictured, true);
      return calls.filter(
        ([name, a]) => name === "scale" && a[0] === -1 && a[1] === 1,
      ).length;
    };
    expect(mirrors(coop)).toBe(0);
    const left = moveCatcher(coop, 1, coop.catchers[1].x - 4);
    expect(mirrors(left)).toBe(1);
  });

  it("never mirrors the letter badge used when a hero has no picture", async () => {
    const { paintDropMoving } = await import("./treasure-drop-game");
    const { moveCatcher } = await import("./logic/treasure-drop");
    const coop = newDropState({ activeSlots: [0], mode: "coop" });
    const left = moveCatcher(coop, 0, coop.catchers[0].x - 4);
    const calls: Array<[string, number[]]> = [];
    paintDropMoving(argsContext(calls), left, HEROES, true);
    expect(calls.some(([name, a]) => name === "scale" && a[0] === -1)).toBe(
      false,
    );
  });
});
