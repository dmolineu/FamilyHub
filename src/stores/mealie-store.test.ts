import { beforeEach, describe, expect, it } from "vitest";
import { MEALIE_STORAGE_KEY } from "@/lib/constants";
import { DEFAULT_MEALIE_RETURN_MINUTES, useMealieStore } from "./mealie-store";

beforeEach(() => {
  localStorage.clear();
  useMealieStore.setState({
    openUrl: null,
    needsPin: false,
    returnMinutes: DEFAULT_MEALIE_RETURN_MINUTES,
  });
});

describe("useMealieStore", () => {
  it("returns to FamilyHub after 20 minutes unless a parent picks otherwise", () => {
    expect(DEFAULT_MEALIE_RETURN_MINUTES).toBe(20);
    expect(useMealieStore.getState().returnMinutes).toBe(20);
  });

  it("opens a page, saying whether a PIN is needed, and closes", () => {
    useMealieStore.getState().open("https://recipes.test", { needsPin: true });
    expect(useMealieStore.getState().openUrl).toBe("https://recipes.test");
    expect(useMealieStore.getState().needsPin).toBe(true);

    useMealieStore.getState().close();
    expect(useMealieStore.getState().openUrl).toBeNull();
  });

  it("keeps the return time on this device, not what is open", () => {
    useMealieStore.getState().setReturnMinutes(45);
    useMealieStore.getState().open("https://recipes.test", { needsPin: false });

    const stored = JSON.parse(localStorage.getItem(MEALIE_STORAGE_KEY) ?? "{}");
    expect(stored.state).toEqual({ returnMinutes: 45 });
  });

  it("ignores a return time it does not offer", () => {
    useMealieStore.getState().setReturnMinutes(7);
    expect(useMealieStore.getState().returnMinutes).toBe(20);
  });
});
