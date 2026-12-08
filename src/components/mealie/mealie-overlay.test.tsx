import { act, fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { setupMswServer } from "@/test/mocks/server";
import {
  render,
  renderWithUser,
  screen,
  seedFamilyStore,
} from "@/test/test-utils";
import { MealieOverlay } from "./mealie-overlay";

setupMswServer();

const PARENT: FamilyMember = {
  id: "member-1",
  name: "Alice",
  color: "coral",
  role: "PARENT",
  hasPin: true,
};

beforeEach(() => {
  seedFamilyStore({ name: "Test Family", members: [PARENT] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("MealieOverlay", () => {
  it("shows Mealie full screen with a way back", () => {
    const onClose = vi.fn();
    render(
      <MealieOverlay
        url="https://recipes.test/g/home/r/fish-tacos"
        needsPin={false}
        returnMinutes={20}
        onClose={onClose}
      />,
    );

    const frame = screen.getByTitle("Mealie");
    expect(frame).toHaveAttribute(
      "src",
      "https://recipes.test/g/home/r/fish-tacos",
    );
    // Cook mode keeps the screen awake from inside the frame.
    expect(frame.getAttribute("allow")).toContain("screen-wake-lock");

    fireEvent.click(screen.getByRole("button", { name: "Back to FamilyHub" }));
    expect(onClose).toHaveBeenCalled();
  });

  it("asks a parent's PIN before showing Mealie when it needs one", async () => {
    const { user } = renderWithUser(
      <MealieOverlay
        url="https://recipes.test"
        needsPin
        returnMinutes={20}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByTitle("Mealie")).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Alice", exact: true }),
    );
    for (const digit of "2468") {
      await user.click(
        screen.getByRole("button", { name: digit, exact: true }),
      );
    }

    expect(await screen.findByTitle("Mealie")).toBeInTheDocument();
  });

  it("warns a minute before going back, and Keep open starts the time again", () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    render(
      <MealieOverlay
        url="https://recipes.test"
        needsPin={false}
        returnMinutes={20}
        onClose={onClose}
      />,
    );

    act(() => vi.advanceTimersByTime(18 * 60 * 1000));
    expect(
      screen.queryByRole("button", { name: "Keep Mealie open" }),
    ).toBeNull();

    act(() => vi.advanceTimersByTime(60 * 1000 + 1000));
    fireEvent.click(screen.getByRole("button", { name: "Keep Mealie open" }));
    expect(
      screen.queryByRole("button", { name: "Keep Mealie open" }),
    ).toBeNull();

    act(() => vi.advanceTimersByTime(19 * 60 * 1000));
    expect(onClose).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(60 * 1000 + 1000));
    expect(onClose).toHaveBeenCalled();
  });
});
