import { act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PARENT_GRACE_IDLE_MS,
  PARENT_GRACE_MS,
  useParentGraceStore,
} from "./parent-grace-store";
import { useScreensaverStore } from "./screensaver-store";
import { useThemeStore } from "./theme-store";

const NOW = new Date("2026-12-01T18:00:00Z").getTime();

function startAsMom(expiresAt = NOW + PARENT_GRACE_MS) {
  useParentGraceStore.getState().start({
    approverMemberId: "mom",
    approverName: "Mom",
    pin: "pp_mom",
    expiresAt,
  });
}

function grace() {
  return useParentGraceStore.getState().grace;
}

function showPerson(memberId: string | null) {
  useThemeStore.getState().showPerson(
    memberId === null
      ? null
      : {
          memberId,
          selection: { kind: "builtin", id: "midnight" },
          lastActiveAt: Date.now(),
        },
  );
}

describe("parent grace (no PIN asked again for 5 minutes on this device)", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    useScreensaverStore.setState({ isActive: false });
    showPerson(null);
  });

  afterEach(() => {
    useParentGraceStore.getState().end(null);
    vi.useRealTimers();
  });

  it("holds the parent who unlocked and what stands in for their PIN", () => {
    startAsMom();

    expect(grace()).toMatchObject({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
    });
  });

  it("ends 5 minutes after the unlock even while the parent keeps tapping", () => {
    startAsMom();

    for (let i = 0; i < 9; i++) {
      act(() => vi.advanceTimersByTime(30_000));
      document.dispatchEvent(new Event("pointerdown"));
    }
    expect(grace()).not.toBeNull();

    act(() => vi.advanceTimersByTime(30_000));
    expect(grace()).toBeNull();
    expect(useParentGraceStore.getState().endedBecause).toMatch(/5 minutes/);
  });

  it("ends when the pass the server gave runs out sooner", () => {
    startAsMom(NOW + 60_000);

    act(() => vi.advanceTimersByTime(60_000));

    expect(grace()).toBeNull();
  });

  it("ends after 2 minutes without a tap or a key", () => {
    startAsMom();

    act(() => vi.advanceTimersByTime(PARENT_GRACE_IDLE_MS - 1_000));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));
    act(() => vi.advanceTimersByTime(PARENT_GRACE_IDLE_MS - 1_000));
    expect(grace()).not.toBeNull();

    act(() => vi.advanceTimersByTime(1_000));
    expect(grace()).toBeNull();
    expect(useParentGraceStore.getState().endedBecause).toMatch(
      /2 minutes without a tap/,
    );
  });

  it("ends when the screensaver starts", () => {
    startAsMom();

    act(() => useScreensaverStore.setState({ isActive: true }));

    expect(grace()).toBeNull();
    expect(useParentGraceStore.getState().endedBecause).toMatch(/screensaver/);
  });

  it("ends when someone else's profile is chosen on this screen", () => {
    startAsMom();

    act(() => showPerson("maya"));

    expect(grace()).toBeNull();
  });

  it("carries on when the parent who unlocked picks their own profile, or the look reverts", () => {
    startAsMom();

    act(() => showPerson("mom"));
    act(() => showPerson(null));

    expect(grace()).not.toBeNull();
  });

  it("ends at once, with no reason to show, when a parent taps Lock", () => {
    startAsMom();

    useParentGraceStore.getState().end(null);

    expect(grace()).toBeNull();
    expect(useParentGraceStore.getState().endedBecause).toBeNull();
  });

  it("stops watching once ended, so a later grace is not ended by old timers", () => {
    startAsMom();
    useParentGraceStore.getState().end(null);
    act(() => vi.advanceTimersByTime(PARENT_GRACE_IDLE_MS - 1_000));

    startAsMom(Date.now() + PARENT_GRACE_MS);
    act(() => vi.advanceTimersByTime(2_000));

    expect(grace()).not.toBeNull();
  });

  it("is never written to storage", () => {
    startAsMom();

    expect(JSON.stringify(localStorage)).not.toContain("pp_mom");
    expect(JSON.stringify(sessionStorage)).not.toContain("pp_mom");
  });
});
