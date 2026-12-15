import { act } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  useParentGraceStore,
  usePinPromptStore,
  useTrustedPhoneStore,
} from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, seedFamilyStore } from "@/test/test-utils";
import { PinPromptHost } from "./pin-prompt-host";

setupMswServer();

function ask() {
  const answered = vi.fn();
  act(() => {
    void usePinPromptStore.getState().ask().then(answered);
  });
  return answered;
}

describe("PinPromptHost", () => {
  beforeEach(() => {
    seedFamilyStore({
      members: [
        {
          id: "mom",
          name: "Mom",
          color: "coral",
          role: "PARENT",
          hasPin: true,
        },
        {
          id: "dad",
          name: "Dad",
          color: "green",
          role: "PARENT",
          hasPin: true,
        },
      ],
    });
    server.use(
      http.post(`${API_BASE}/family/unlock`, () =>
        HttpResponse.json({
          data: { pass: "pp_typed", expiresAt: "2099-01-01T00:00:00Z" },
          message: "Unlocked",
        }),
      ),
    );
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_phone",
      expiresAt: Date.now() + 300_000,
      fromPhone: true,
    });
    useTrustedPhoneStore
      .getState()
      .trust({ id: "p1", token: "tp_x", memberId: "mom" });
  });

  it("asks the phone's owner for their PIN and lets the step go on", async () => {
    const { user } = renderWithUser(<PinPromptHost />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const answered = ask();
    expect(
      await screen.findByRole("dialog", { name: "Your PIN, please" }),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Mom's PIN"), "2468");

    await vi.waitFor(() => expect(answered).toHaveBeenCalledWith(true));
    expect(useParentGraceStore.getState().typed?.pin).toBe("pp_typed");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("leaves the PIN field alone, so a phone's keyboard doesn't cover the keypad", async () => {
    renderWithUser(<PinPromptHost />);
    ask();
    const dialog = await screen.findByRole("dialog");
    await vi.waitFor(() => expect(dialog).toHaveFocus());
    expect(screen.getByLabelText("Mom's PIN")).not.toHaveFocus();
  });

  it("asks even when a PIN typed a moment ago is there: the server refused it", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_old",
      expiresAt: Date.now() + 300_000,
    });
    renderWithUser(<PinPromptHost />);
    ask();
    expect(await screen.findByLabelText("Mom's PIN")).toBeInTheDocument();
  });

  it("shows the parents' faces on a screen that is nobody's phone", async () => {
    useTrustedPhoneStore.getState().clear();
    renderWithUser(<PinPromptHost />);
    ask();
    expect(
      await screen.findByRole("button", { name: "Dad" }),
    ).toBeInTheDocument();
  });

  it("closing it cancels the step", async () => {
    const { user } = renderWithUser(<PinPromptHost />);
    const answered = ask();
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(answered).toHaveBeenCalledWith(false));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks nothing, and leaves nobody waiting, once it is gone", async () => {
    const view = renderWithUser(<PinPromptHost />);
    const answered = ask();
    view.unmount();
    await vi.waitFor(() => expect(answered).toHaveBeenCalledWith(false));
    expect(usePinPromptStore.getState().hosted).toBe(false);
  });
});
