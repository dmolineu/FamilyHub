import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FrameStats } from "./engine/frame-stats";
import { FrameMeter } from "./frame-meter";

describe("FrameMeter", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows frames per second, frame time and the game's own work", () => {
    const stats = new FrameStats();
    for (let i = 0; i <= 30; i++) stats.record(1000 + i * (1000 / 30), 4);
    render(<FrameMeter stats={stats} />);
    act(() => vi.advanceTimersByTime(600));
    const meter = screen.getByRole("status", { name: "Frame meter" });
    expect(meter.textContent).toContain("30 fps");
    expect(meter.textContent).toContain("33.3 ms");
    expect(meter.textContent).toContain("work 4.0");
  });

  it("waits quietly for frames", () => {
    render(<FrameMeter stats={new FrameStats()} />);
    act(() => vi.advanceTimersByTime(600));
    expect(
      screen.getByRole("status", { name: "Frame meter" }).textContent,
    ).toContain("waiting");
  });
});
