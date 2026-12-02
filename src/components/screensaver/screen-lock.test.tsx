import { act, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { useScreensaverStore } from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { ScreenLockSheet } from "./screen-lock-sheet";
import { ScreensaverHost } from "./screensaver-host";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
];

describe("Screen lock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-01T20:00:00Z"));
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    server.use(
      http.post(`${API_BASE}/family/unlock`, async ({ request }) => {
        const body = (await request.json()) as { pin?: string };
        if (body.pin === "1234") {
          return HttpResponse.json({
            data: {
              pass: "pp_test",
              expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
            },
            message: "",
          });
        }
        return HttpResponse.json(
          { message: "Wrong PIN. Try again." },
          { status: 403 },
        );
      }),
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("asks for a duration (minutes or hours) and a parent PIN, then locks in screensaver", async () => {
    const onClose = vi.fn();
    const { user } = renderWithUser(
      <ScreenLockSheet isOpen onClose={onClose} />,
    );

    // Switch to hours and pick 2 hours.
    await user.click(screen.getByRole("button", { name: "Hours" }));
    const input = screen.getByLabelText(/how long/i);
    await user.clear(input);
    await user.type(input, "2");

    // Pick Mom and enter her PIN.
    await user.click(screen.getByRole("button", { name: "Mom" }));
    for (const digit of "1234") {
      await user.click(screen.getByRole("button", { name: digit }));
    }

    const expectedUntil = Date.now() + 2 * 60 * 60_000;
    await waitFor(() => {
      expect(useScreensaverStore.getState().isActive).toBe(true);
      expect(useScreensaverStore.getState().lockedUntil).toBeGreaterThanOrEqual(
        expectedUntil - 2000,
      );
      expect(useScreensaverStore.getState().lockedUntil).toBeLessThanOrEqual(
        expectedUntil + 2000,
      );
    });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it("requires a parent PIN to exit while locked, and unlocks when entered", async () => {
    const until = Date.now() + 30 * 60_000;
    useScreensaverStore.getState().lockUntil(until);

    const { user } = renderWithUser(<ScreensaverHost enabled />);
    const saver = await screen.findByTestId("screensaver");
    expect(screen.getByText(/locked/i)).toBeInTheDocument();

    // Tapping opens the parent PIN prompt instead of dismissing.
    await user.click(saver);
    const unlockDialog = await screen.findByRole("dialog", {
      name: /unlock screen/i,
    });
    expect(useScreensaverStore.getState().isActive).toBe(true);

    // Wrong PIN keeps it locked.
    await user.click(within(unlockDialog).getByRole("button", { name: "Mom" }));
    for (const digit of "9999") {
      await user.click(
        within(unlockDialog).getByRole("button", { name: digit }),
      );
    }
    expect(await within(unlockDialog).findByRole("alert")).toHaveTextContent(
      /wrong pin/i,
    );
    expect(useScreensaverStore.getState().isActive).toBe(true);

    // Right PIN unlocks and exits the screensaver.
    for (const digit of "1234") {
      await user.click(
        within(unlockDialog).getByRole("button", { name: digit }),
      );
    }
    await waitFor(() => {
      expect(useScreensaverStore.getState().isActive).toBe(false);
      expect(useScreensaverStore.getState().lockedUntil).toBeNull();
    });
  });

  it("automatically unlocks and exits when the timer runs out", async () => {
    const until = Date.now() + 5 * 60_000;
    useScreensaverStore.getState().lockUntil(until);

    renderWithUser(<ScreensaverHost enabled />);
    await screen.findByTestId("screensaver");

    act(() => {
      vi.advanceTimersByTime(5 * 60_000 - 1000);
    });
    expect(useScreensaverStore.getState().isActive).toBe(true);

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(useScreensaverStore.getState().isActive).toBe(false);
    expect(useScreensaverStore.getState().lockedUntil).toBeNull();
  });
});
