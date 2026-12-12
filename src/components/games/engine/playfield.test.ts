import { describe, expect, it } from "vitest";
import { fitWorld, pixelRatio, StillLayer, toWorldPoint } from "./playfield";

const WORLD = { w: 160, h: 90 };

describe("fitWorld", () => {
  it("scales the world to fill the width of a wide screen, centred top to bottom", () => {
    expect(fitWorld(1600, 1000, WORLD)).toEqual({
      scale: 10,
      offsetX: 0,
      offsetY: 50,
    });
  });

  it("fills the height of a tall screen, centred side to side", () => {
    expect(fitWorld(400, 90, WORLD)).toEqual({
      scale: 1,
      offsetX: 120,
      offsetY: 0,
    });
  });

  it("is a safe no-op for a play area not laid out yet", () => {
    expect(fitWorld(0, 0, WORLD).scale).toBe(0);
  });
});

describe("toWorldPoint", () => {
  it("turns a touch on the screen into a point in the world", () => {
    const rect = { left: 100, top: 20, width: 1600, height: 1000 };
    expect(toWorldPoint(100, 70, rect, WORLD)).toEqual({ x: 0, y: 0 });
    expect(toWorldPoint(900, 520, rect, WORLD)).toEqual({ x: 80, y: 45 });
  });

  it("gives the world's corner rather than dividing by zero before layout", () => {
    const rect = { left: 0, top: 0, width: 0, height: 0 };
    expect(toWorldPoint(10, 10, rect, WORLD)).toEqual({ x: 0, y: 0 });
  });
});

describe("pixelRatio", () => {
  it("draws sharp on high-density screens, capped at 2 to spare the Pi", () => {
    expect(pixelRatio(1)).toBe(1);
    expect(pixelRatio(1.5)).toBe(1.5);
    expect(pixelRatio(3)).toBe(2);
    expect(pixelRatio(undefined)).toBe(1);
  });
});

describe("StillLayer", () => {
  function layer() {
    const made: Array<{ w: number; h: number }> = [];
    let paints = 0;
    const still = new StillLayer((w, h) => {
      made.push({ w, h });
      return {
        image: { w, h } as unknown as CanvasImageSource,
        ctx: {} as CanvasRenderingContext2D,
      };
    });
    const get = (key: string, w = 100, h = 50) =>
      still.get(key, w, h, () => {
        paints++;
      });
    return { get, made, paints: () => paints };
  }

  it("paints once, then hands back the same picture while the key holds", () => {
    const l = layer();
    const first = l.get("bricks:1,2,3");
    expect(l.get("bricks:1,2,3")).toBe(first);
    expect(l.paints()).toBe(1);
  });

  it("paints again when the key changes, and makes a new picture for a new size", () => {
    const l = layer();
    l.get("a");
    l.get("b");
    expect(l.paints()).toBe(2);
    expect(l.made).toHaveLength(1);
    l.get("b", 200, 100);
    expect(l.made).toEqual([
      { w: 100, h: 50 },
      { w: 200, h: 100 },
    ]);
    expect(l.paints()).toBe(3);
  });

  it("is nothing where the browser has no canvas (the tests)", () => {
    const still = new StillLayer(() => null);
    expect(still.get("a", 10, 10, () => undefined)).toBeNull();
  });
});
