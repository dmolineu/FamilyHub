import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useLiveState } from "./use-live-state";

describe("useLiveState", () => {
  it("applies each change to the newest state at once and shows it", () => {
    const { result } = renderHook(() => useLiveState(() => ({ n: 0 })));
    let returned: { n: number } | undefined;
    act(() => {
      result.current[1]((s) => ({ n: s.n + 1 }));
      // A tap and a frame in the same moment: neither is lost.
      returned = result.current[1]((s) => ({ n: s.n + 10 }));
    });
    expect(returned).toEqual({ n: 11 });
    expect(result.current[0]).toEqual({ n: 11 });
  });

  it("can start over from a fresh state", () => {
    const { result } = renderHook(() => useLiveState(() => ({ n: 5 })));
    act(() => {
      result.current[1](() => ({ n: 0 }));
    });
    expect(result.current[0]).toEqual({ n: 0 });
  });

  it("with a view key, re-renders only when the key changes, but keeps the newest state", () => {
    let renders = 0;
    const { result } = renderHook(() => {
      renders++;
      return useLiveState(
        () => ({ x: 0, score: 0 }),
        (s) => String(s.score),
      );
    });
    const before = renders;
    let returned: { x: number; score: number } | undefined;
    act(() => {
      // 30 animation frames that only move things on the canvas.
      for (let i = 0; i < 30; i++) {
        returned = result.current[1]((s) => ({ ...s, x: s.x + 1 }));
      }
    });
    expect(returned).toEqual({ x: 30, score: 0 });
    expect(renders).toBe(before);
    act(() => {
      result.current[1]((s) => ({ ...s, score: 1 }));
    });
    expect(renders).toBe(before + 1);
    expect(result.current[0]).toEqual({ x: 30, score: 1 });
  });
});
