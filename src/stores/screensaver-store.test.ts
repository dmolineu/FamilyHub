import { describe, expect, it } from "vitest";
import { SCREENSAVER_STORAGE_KEY } from "@/lib/constants";
import { DEFAULT_NIGHT, useScreensaverStore } from "./screensaver-store";

async function rehydrateWith(stored: unknown) {
  localStorage.setItem(
    SCREENSAVER_STORAGE_KEY,
    JSON.stringify({ state: stored, version: 0 }),
  );
  await useScreensaverStore.persist.rehydrate();
  return useScreensaverStore.getState();
}

describe("screensaver store", () => {
  it("keeps this device's night hours across a reload", async () => {
    const state = await rehydrateWith({
      delay: 10,
      night: { enabled: true, from: "21:00", to: "07:00" },
    });
    expect(state.delay).toBe(10);
    expect(state.night).toEqual({ enabled: true, from: "21:00", to: "07:00" });
  });

  it("falls back to the default hours for a broken saved value", async () => {
    const state = await rehydrateWith({
      delay: "auto",
      night: { enabled: true, from: "9pm", to: "07:00" },
    });
    expect(state.night).toEqual(DEFAULT_NIGHT);
  });

  it("locks until a future time, ignores normal stop while locked, and persists across reload", async () => {
    const future = Date.now() + 30 * 60_000;
    useScreensaverStore.getState().lockUntil(future);
    expect(useScreensaverStore.getState().isActive).toBe(true);
    expect(useScreensaverStore.getState().lockedUntil).toBe(future);

    // Normal dismiss must not exit a locked screensaver.
    useScreensaverStore.getState().stop();
    expect(useScreensaverStore.getState().isActive).toBe(true);

    // Reloading while locked keeps the lock active.
    const reloaded = await rehydrateWith({
      delay: "auto",
      lockedUntil: future,
    });
    expect(reloaded.lockedUntil).toBe(future);
    expect(reloaded.isActive).toBe(true);

    // An expired saved lock is dropped on reload.
    const expired = await rehydrateWith({
      delay: "auto",
      lockedUntil: Date.now() - 1000,
    });
    expect(expired.lockedUntil).toBeNull();

    useScreensaverStore.getState().unlock();
    expect(useScreensaverStore.getState().lockedUntil).toBeNull();
    expect(useScreensaverStore.getState().isActive).toBe(false);
  });
});
