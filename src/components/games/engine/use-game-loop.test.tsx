import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FrameStats } from "./frame-stats";
import {
  frameStep,
  GamePausedContext,
  MAX_FRAME_MS,
  useGameLoop,
} from "./use-game-loop";

describe("frameStep", () => {
  it("is the time since the last frame, capped so a stall doesn't jump the game", () => {
    expect(frameStep(1000, 1016)).toBe(16);
    expect(frameStep(1000, 5000)).toBe(MAX_FRAME_MS);
    expect(frameStep(null, 1000)).toBe(0);
    expect(frameStep(1000, 990)).toBe(0);
  });
});

describe("useGameLoop", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("calls back every frame while running, and stops when told", () => {
    const steps: number[] = [];
    const { rerender, unmount } = renderHook(
      ({ on }) => useGameLoop((dt) => steps.push(dt), on),
      { initialProps: { on: true } },
    );

    act(() => vi.advanceTimersByTime(500));
    const total = steps.reduce((a, b) => a + b, 0);
    expect(steps.length).toBeGreaterThan(10);
    expect(total).toBeGreaterThan(400);
    expect(Math.max(...steps)).toBeLessThanOrEqual(MAX_FRAME_MS);

    rerender({ on: false });
    const count = steps.length;
    act(() => vi.advanceTimersByTime(500));
    expect(steps.length).toBe(count);
    unmount();
  });

  it("stands still while the game is paused, and goes on without a jump", () => {
    // User, 2026-12-14: time's up pauses the game while the player adds time.
    const steps: number[] = [];
    let paused = true;
    const { rerender } = renderHook(
      () => useGameLoop((dt) => steps.push(dt), true),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GamePausedContext.Provider value={paused}>
            {children}
          </GamePausedContext.Provider>
        ),
      },
    );
    act(() => vi.advanceTimersByTime(500));
    expect(steps).toEqual([]);
    paused = false;
    rerender();
    act(() => vi.advanceTimersByTime(100));
    expect(steps.length).toBeGreaterThan(0);
    expect(Math.max(...steps)).toBeLessThanOrEqual(MAX_FRAME_MS);
  });

  it("uses the newest callback without restarting the loop", () => {
    const seen: string[] = [];
    const { rerender } = renderHook(
      ({ name }) => useGameLoop(() => seen.push(name), true),
      { initialProps: { name: "a" } },
    );
    act(() => vi.advanceTimersByTime(50));
    rerender({ name: "b" });
    act(() => vi.advanceTimersByTime(50));
    expect(seen.at(-1)).toBe("b");
  });

  it("records each frame for the frame meter when given somewhere to keep it", () => {
    const stats = new FrameStats();
    renderHook(() => useGameLoop(() => {}, true, stats));
    act(() => vi.advanceTimersByTime(500));
    expect(stats.summary()?.fps).toBeGreaterThan(10);
  });
});
