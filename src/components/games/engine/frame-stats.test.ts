import { describe, expect, it } from "vitest";
import { FrameStats, fpsMeterOn } from "./frame-stats";

describe("FrameStats", () => {
  it("has nothing to say before two frames", () => {
    const stats = new FrameStats();
    expect(stats.summary()).toBeNull();
    stats.record(1000, 1);
    expect(stats.summary()).toBeNull();
  });

  it("counts frames per second and the game's own work per frame", () => {
    const stats = new FrameStats();
    for (let i = 0; i <= 60; i++)
      stats.record(1000 + i * (1000 / 60), i === 30 ? 9 : 2);
    const s = stats.summary();
    expect(s?.fps).toBeCloseTo(60, 0);
    expect(s?.frameMs).toBeCloseTo(16.7, 1);
    expect(s?.workMaxMs).toBe(9);
    expect(s?.workAvgMs).toBeCloseTo(2.1, 1);
    expect(s?.slow).toBe(0);
  });

  it("shows a 30 fps game and its long frames", () => {
    const stats = new FrameStats();
    let t = 1000;
    for (let i = 0; i < 30; i++) {
      stats.record(t, 3);
      t += i === 10 ? 100 : 1000 / 30;
    }
    const s = stats.summary();
    expect(s?.fps).toBeLessThan(31);
    expect(s?.worstMs).toBe(100);
    expect(s?.slow).toBe(29); // every frame is longer than a 60 Hz refresh
  });

  it("looks at the last two seconds only", () => {
    const stats = new FrameStats();
    stats.record(0, 50); // long gone by the end
    for (let t = 5000; t <= 7000; t += 1000 / 60) stats.record(t, 1);
    const s = stats.summary();
    expect(s?.workMaxMs).toBe(1);
    expect(s?.worstMs).toBeLessThan(20);
  });
});

describe("fpsMeterOn", () => {
  it("is on when the address asks for it", () => {
    expect(fpsMeterOn("?display=wall&fps=1")).toBe(true);
    expect(fpsMeterOn("?fps")).toBe(true);
    expect(fpsMeterOn("?display=wall")).toBe(false);
    expect(fpsMeterOn("")).toBe(false);
  });
});
