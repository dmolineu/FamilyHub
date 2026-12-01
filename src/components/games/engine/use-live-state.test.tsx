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
});
