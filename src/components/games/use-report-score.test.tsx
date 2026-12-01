import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useReportScore } from "./use-report-score";

describe("useReportScore", () => {
  it("reports the score once when a round ends", () => {
    const onScore = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ score, over }) => useReportScore(onScore, score, over),
      { initialProps: { score: 10, over: false } },
    );
    rerender({ score: 25, over: false });
    expect(onScore).not.toHaveBeenCalled();
    rerender({ score: 25, over: true });
    rerender({ score: 25, over: true });
    unmount();
    expect(onScore).toHaveBeenCalledTimes(1);
    expect(onScore).toHaveBeenCalledWith(25);
  });

  it("reports the round so far when the game closes mid-round (time up, change game, stop)", () => {
    const onScore = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ score }) => useReportScore(onScore, score, false),
      { initialProps: { score: 0 } },
    );
    rerender({ score: 42 });
    unmount();
    expect(onScore).toHaveBeenCalledWith(42);
  });

  it("reports a new round after Again, and never a zero", () => {
    const onScore = vi.fn();
    const { rerender, unmount } = renderHook(
      ({ score, over }) => useReportScore(onScore, score, over),
      { initialProps: { score: 0, over: true } },
    );
    expect(onScore).not.toHaveBeenCalled();
    rerender({ score: 0, over: false });
    rerender({ score: 7, over: false });
    rerender({ score: 7, over: true });
    rerender({ score: 0, over: false });
    unmount();
    expect(onScore.mock.calls).toEqual([[7]]);
  });

  it("is fine without anyone listening", () => {
    const { rerender, unmount } = renderHook(
      ({ over }) => useReportScore(undefined, 5, over),
      { initialProps: { over: false } },
    );
    rerender({ over: true });
    expect(() => unmount()).not.toThrow();
  });
});
