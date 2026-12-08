import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMealieStore, useScreensaverStore } from "@/stores";
import { render } from "@/test/test-utils";
import { ScreensaverHost } from "./screensaver-host";

beforeEach(() => {
  vi.useFakeTimers();
  useScreensaverStore.setState({
    delay: 1,
    isActive: false,
    lockedUntil: null,
  });
  useMealieStore.setState({ openUrl: null, needsPin: false });
});

afterEach(() => {
  vi.useRealTimers();
  useMealieStore.setState({ openUrl: null });
});

describe("ScreensaverHost", () => {
  it("starts after the idle time", () => {
    render(<ScreensaverHost enabled />);
    act(() => vi.advanceTimersByTime(61 * 1000));
    expect(useScreensaverStore.getState().isActive).toBe(true);
  });

  it("waits while Mealie is open, since taps inside it cannot be seen", () => {
    useMealieStore.setState({ openUrl: "https://recipes.test" });
    render(<ScreensaverHost enabled />);
    act(() => vi.advanceTimersByTime(30 * 60 * 1000));
    expect(useScreensaverStore.getState().isActive).toBe(false);
  });
});
