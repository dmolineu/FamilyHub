import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clearSpriteCache,
  drawSprite,
  drawTextSprite,
  SPRITE_PX_PER_UNIT,
} from "./sprite-cache";

/** A canvas context that records the names of the calls made on it. */
function recordingContext(calls: string[]) {
  const ctx: Record<string, unknown> = {
    fillStyle: "",
    font: "",
    textAlign: "",
    textBaseline: "",
  };
  for (const name of [
    "fillRect",
    "fillText",
    "save",
    "restore",
    "translate",
    "scale",
    "drawImage",
    "arc",
  ]) {
    ctx[name] = (...args: unknown[]) =>
      calls.push(`${name}(${args.join(",")})`);
  }
  return ctx as unknown as CanvasRenderingContext2D;
}

describe("sprite cache (curves and text drawn once, copied every frame)", () => {
  let spriteCalls: string[];

  beforeEach(() => {
    clearSpriteCache();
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

  it("paints a sprite once at 16 px per world unit, then only copies it", () => {
    expect(SPRITE_PX_PER_UNIT).toBe(16);
    const paint = vi.fn((g: CanvasRenderingContext2D) => g.arc(1, 1, 1, 0, 6));
    const frame: string[] = [];
    drawSprite(recordingContext(frame), "blob", 10, 20, 4, 3, paint);
    drawSprite(recordingContext(frame), "blob", 50, 60, 4, 3, paint);

    expect(paint).toHaveBeenCalledTimes(1);
    expect(spriteCalls.filter((c) => c.startsWith("arc"))).toHaveLength(1);
    expect(spriteCalls).toContain(
      `scale(${SPRITE_PX_PER_UNIT},${SPRITE_PX_PER_UNIT})`,
    );
    expect(frame.filter((c) => c.startsWith("arc"))).toEqual([]);
    // The 1-unit pad around the sprite is drawn outside its box.
    expect(frame.filter((c) => c.startsWith("drawImage"))).toEqual([
      expect.stringMatching(/,9,19,6,5\)$/),
      expect.stringMatching(/,49,59,6,5\)$/),
    ]);
  });

  it("draws text into a cached label instead of on every frame", () => {
    const frame: string[] = [];
    drawTextSprite(recordingContext(frame), "+10", 80, 40, { size: 4 });
    drawTextSprite(recordingContext(frame), "+10", 80, 30, { size: 4 });

    expect(frame.filter((c) => c.startsWith("fillText"))).toEqual([]);
    expect(frame.filter((c) => c.startsWith("drawImage"))).toHaveLength(2);
    expect(
      spriteCalls.filter((c) => c.startsWith("fillText")),
    ).not.toHaveLength(0);
  });

  it("draws directly when no off-screen canvas can be made (the tests, an old browser)", () => {
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockImplementation(
      () => null,
    );
    const frame: string[] = [];
    drawSprite(recordingContext(frame), "blob", 10, 20, 4, 3, (g) =>
      g.arc(1, 1, 1, 0, 6),
    );
    drawTextSprite(recordingContext(frame), "Go", 5, 5, { size: 4 });

    expect(frame).toContain("translate(10,20)");
    expect(frame.filter((c) => c.startsWith("arc"))).toHaveLength(1);
    expect(
      frame.filter((c) => c.startsWith("fillText")).length,
    ).toBeGreaterThan(0);
  });
});
