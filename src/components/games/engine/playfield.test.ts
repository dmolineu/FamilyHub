import { describe, expect, it } from "vitest";
import { fitWorld, pixelRatio, toWorldPoint } from "./playfield";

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
