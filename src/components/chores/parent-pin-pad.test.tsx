import { act } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FamilyMember } from "@/lib/types";
import { useParentGraceStore } from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, seedFamilyStore } from "@/test/test-utils";
import { ParentPinPad, type ParentPinPadProps } from "./parent-pin-pad";

setupMswServer();

const MOM: FamilyMember = {
  id: "mom",
  name: "Mom",
  color: "coral",
  role: "PARENT",
  hasPin: true,
};
const DAD: FamilyMember = {
  id: "dad",
  name: "Dad",
  color: "green",
  role: "PARENT",
  hasPin: false,
};
const MAYA: FamilyMember = {
  id: "maya",
  name: "Maya",
  color: "teal",
  role: "KID",
  hasPin: false,
};

function renderPad(onSubmit = vi.fn().mockResolvedValue(undefined)) {
  return {
    onSubmit,
    ...renderWithUser(
      <ParentPinPad
        prompt="Who is approving?"
        submitLabel="Approve"
        onSubmit={onSubmit}
      />,
    ),
  };
}

describe("ParentPinPad", () => {
  beforeEach(() => {
    seedFamilyStore({ members: [MOM, DAD, MAYA] });
  });

  it("starts with the faces of the parents who have a PIN", () => {
    renderPad();

    expect(screen.getByText("Who is approving?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mom" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Maya" }),
    ).not.toBeInTheDocument();
    // Dad cannot approve until he sets a PIN, and the pad says so.
    expect(
      screen.queryByRole("button", { name: "Dad" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Dad hasn't set a PIN yet/)).toBeInTheDocument();
  });

  it("shows each parent's picture on their face button", () => {
    seedFamilyStore({
      members: [{ ...MOM, avatarUrl: "builtin:owl" }, DAD, MAYA],
    });
    renderPad();
    const mom = screen.getByRole("button", { name: "Mom" });
    expect(mom.querySelector('svg[data-avatar-key="owl"]')).not.toBeNull();
  });

  it("checks the PIN the moment its fourth digit is tapped", async () => {
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    for (const digit of ["2", "4", "6"]) {
      await user.click(screen.getByRole("button", { name: digit }));
    }
    expect(onSubmit).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "8" }));

    // No button to press: the fourth digit sends it.
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("mom", "2468");
  });

  it("checks a PIN typed on a keyboard without clicking into the field", async () => {
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    // Nothing focused: the keys still reach the pad.
    expect(screen.getByLabelText("Mom's PIN")).not.toHaveFocus();
    await user.keyboard("247{Backspace}");
    expect(screen.getByLabelText("Mom's PIN")).toHaveValue("24");
    await user.keyboard("68");

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("mom", "2468");
  });

  it("checks a PIN typed into the field, as a phone keyboard does", async () => {
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.type(screen.getByLabelText("Mom's PIN"), "2468");

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith("mom", "2468");
  });

  it("sends each PIN once, even when Enter follows the fourth digit", async () => {
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    for (const digit of ["2", "4", "6", "8"]) {
      await user.click(screen.getByRole("button", { name: digit }));
    }
    // The "8" key still has focus; a second send would cost a try.
    await user.keyboard("{Enter}");

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("takes four digits and ignores keys while the PIN is checked", async () => {
    const { user, onSubmit } = renderPad(
      vi.fn().mockReturnValue(new Promise(() => {})),
    );

    await user.click(screen.getByRole("button", { name: "Mom" }));
    expect(screen.getByLabelText("Mom's PIN")).toHaveAttribute(
      "maxlength",
      "4",
    );
    await user.keyboard("2468");
    expect(screen.getByRole("button", { name: "Checking…" })).toBeDisabled();
    await user.keyboard("1{Backspace}");
    await user.click(screen.getByRole("button", { name: "3" }));

    expect(screen.getByLabelText("Mom's PIN")).toHaveValue("2468");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("leaves typing in another field alone", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { user } = renderWithUser(
      <>
        <input aria-label="Reason" />
        <ParentPinPad
          prompt="Who is approving?"
          submitLabel="Approve"
          onSubmit={onSubmit}
        />
      </>,
    );

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.click(screen.getByLabelText("Reason"));
    await user.keyboard("12{Enter}");

    expect(screen.getByLabelText("Reason")).toHaveValue("12");
    expect(screen.getByLabelText("Mom's PIN")).toHaveValue("");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the server's answer to a wrong PIN and clears the PIN", async () => {
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.type(screen.getByLabelText("Mom's PIN"), "0000");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Wrong PIN for Mom. 4 tries left.",
    );
    expect(screen.getByLabelText("Mom's PIN")).toHaveValue("");
  });

  it("checks the next PIN as soon as it is entered after a wrong one", async () => {
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("0000");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    await user.keyboard("2468");

    // The wrong PIN never got past the server's unlock.
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenLastCalledWith("mom", "2468");
  });

  it("shows why the step failed after a right PIN, and clears the PIN", async () => {
    const { user } = renderPad(
      vi.fn().mockRejectedValue(new Error("That reward is gone.")),
    );

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("2468");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That reward is gone.",
    );
    expect(screen.getByLabelText("Mom's PIN")).toHaveValue("");
  });

  it("keeps the send button off until the PIN has four digits", async () => {
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.type(screen.getByLabelText("Mom's PIN"), "246");

    expect(screen.getByRole("button", { name: "Approve" })).toBeDisabled();
  });

  it("says how to get started when no parent has a PIN", () => {
    seedFamilyStore({ members: [DAD, MAYA] });
    renderPad();

    expect(screen.getByText(/No parent has set a PIN yet/)).toHaveTextContent(
      "tap their name in the menu",
    );
  });
});

describe("ParentPinPad password managers", () => {
  it("keeps a saved sign-in password out of the PIN field", async () => {
    seedFamilyStore({ members: [MOM] });
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));

    expect(screen.getByLabelText("Mom's PIN")).toHaveAttribute(
      "autocomplete",
      "one-time-code",
    );
  });
});

/** An unlock that answers like today's server: a pass for the PIN or Mom's app code. */
function serverWithPasses(sent: unknown[] = []) {
  server.use(
    http.post(`${API_BASE}/family/unlock`, async ({ request }) => {
      const body = (await request.json()) as { pin: string };
      sent.push(body);
      if (body.pin === "2468" || body.pin === "135790") {
        return HttpResponse.json({
          data: { pass: "pp_mom", expiresAt: "2099-01-01T00:00:00Z" },
          message: "Unlocked",
        });
      }
      if (body.pin === "9999") {
        return HttpResponse.json(
          {
            message: "Wrong PIN. Mom's PIN is now locked for 15 minutes.",
          },
          { status: 403 },
        );
      }
      return HttpResponse.json(
        {
          message:
            body.pin.length === 6
              ? "Wrong code for Mom. 3 tries left."
              : "Wrong PIN for Mom. 4 tries left.",
        },
        { status: 403 },
      );
    }),
  );
  return sent;
}

describe("ParentPinPad passes and app codes", () => {
  const MOM_WITH_APP: FamilyMember = { ...MOM, hasAuthenticator: true };

  beforeEach(() => {
    seedFamilyStore({ members: [MOM, { ...DAD, hasPin: true }, MAYA] });
  });

  it("unlocks with the server first, then goes ahead with the pass it gave", async () => {
    const sent = serverWithPasses();
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("2468");

    await vi.waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("mom", "pp_mom"),
    );
    expect(sent).toEqual([{ approverMemberId: "mom", pin: "2468" }]);
    expect(useParentGraceStore.getState().grace).toMatchObject({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
    });
  });

  it("does not ask again on this device while the 5 minutes last", async () => {
    serverWithPasses();
    const first = renderPad();
    await first.user.click(screen.getByRole("button", { name: "Mom" }));
    await first.user.keyboard("2468");
    await vi.waitFor(() => expect(first.onSubmit).toHaveBeenCalled());
    first.unmount();

    const { user, onSubmit } = renderPad();

    expect(screen.getByText(/Going ahead as Mom/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Mom's PIN")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Approve" }));
    expect(onSubmit).toHaveBeenCalledWith("mom", "pp_mom");
  });

  it("asks for the PIN within the 5 minutes when told to ask every time", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    renderWithUser(
      <ParentPinPad
        prompt="Mom's PIN to play"
        submitLabel="Play"
        memberId="mom"
        askEveryTime
        onSubmit={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Mom's PIN")).toBeInTheDocument();
    expect(screen.queryByText(/Going ahead as Mom/)).not.toBeInTheDocument();
  });

  it("lets someone say they are not that parent, which ends the 5 minutes", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Not Mom?" }));

    expect(useParentGraceStore.getState().grace).toBeNull();
    expect(screen.getByRole("button", { name: "Dad" })).toBeInTheDocument();
  });

  it("asks again, and forgets the parent, when the server says their unlock has ended", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_mom",
      expiresAt: Date.now() + 300_000,
    });
    const { user } = renderPad(
      vi
        .fn()
        .mockRejectedValue(
          new Error("Mom's unlock has ended. Enter a PIN again."),
        ),
    );

    await user.click(screen.getByRole("button", { name: "Approve" }));

    expect(await screen.findByText(/unlock has ended/)).toBeInTheDocument();
    expect(useParentGraceStore.getState().grace).toBeNull();
    expect(screen.getByText("Who is approving?")).toBeInTheDocument();
  });

  it("for a parent with an app, says PIN or code and takes up to 6 digits", async () => {
    seedFamilyStore({ members: [MOM_WITH_APP, MAYA] });
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));

    expect(screen.getByLabelText("Mom's PIN or app code")).toHaveAttribute(
      "maxlength",
      "6",
    );
  });

  it("for a parent with an app, still opens at once with the PIN", async () => {
    seedFamilyStore({ members: [MOM_WITH_APP, MAYA] });
    const sent = serverWithPasses();
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("2468");

    await vi.waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("mom", "pp_mom"),
    );
    expect(sent).toHaveLength(1);
  });

  it("for a parent with an app, keeps 4 digits that are not the PIN and checks them again as a 6-digit code", async () => {
    seedFamilyStore({ members: [MOM_WITH_APP, MAYA] });
    const sent = serverWithPasses();
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("1357");

    expect(await screen.findByText(/keep typing/i)).toBeInTheDocument();
    expect(screen.getByLabelText("Mom's PIN or app code")).toHaveValue("1357");
    expect(onSubmit).not.toHaveBeenCalled();

    await user.keyboard("90");

    await vi.waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("mom", "pp_mom"),
    );
    expect(sent).toEqual([
      { approverMemberId: "mom", pin: "1357" },
      { approverMemberId: "mom", pin: "135790" },
    ]);
  });

  it("for a parent with an app, clears a wrong 6-digit code and says so", async () => {
    seedFamilyStore({ members: [MOM_WITH_APP, MAYA] });
    serverWithPasses();
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("1357");
    await screen.findByText(/keep typing/i);
    await user.keyboard("00");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Wrong code for Mom. 3 tries left.",
    );
    expect(screen.getByLabelText("Mom's PIN or app code")).toHaveValue("");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("for a parent with an app, does not wait for more digits once the PIN is locked", async () => {
    seedFamilyStore({ members: [MOM_WITH_APP, MAYA] });
    serverWithPasses();
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("9999");

    expect(await screen.findByRole("alert")).toHaveTextContent(/locked/);
    expect(screen.getByLabelText("Mom's PIN or app code")).toHaveValue("");
  });

  it("for a parent without an app, never waits for more digits", async () => {
    serverWithPasses();
    const { user } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("1357");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Wrong PIN for Mom. 4 tries left.",
    );
    expect(screen.getByLabelText("Mom's PIN")).toHaveValue("");
  });

  it("goes ahead with the PIN itself when the server gives no pass (an older server)", async () => {
    const { user, onSubmit } = renderPad();

    await user.click(screen.getByRole("button", { name: "Mom" }));
    await user.keyboard("2468");

    await vi.waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("mom", "2468"),
    );
    expect(useParentGraceStore.getState().grace?.pin).toBe("2468");
  });
});

describe("ParentPinPad on a parent's trusted phone", () => {
  const unlocked = (pin: string, fromPhone: boolean, name = "Mom") =>
    useParentGraceStore.getState().start({
      approverMemberId: name.toLowerCase(),
      approverName: name,
      pin,
      expiresAt: Date.now() + 300_000,
      fromPhone,
    });

  function renderOn(props: Partial<ParentPinPadProps>) {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    return {
      onSubmit,
      ...renderWithUser(
        <ParentPinPad
          prompt="Who is it?"
          submitLabel="Go"
          onSubmit={onSubmit}
          {...props}
        />,
      ),
    };
  }

  beforeEach(() => {
    seedFamilyStore({ members: [MOM, { ...DAD, hasPin: true }, MAYA] });
    unlocked("pp_phone", true);
  });

  it("says whose phone it is and goes ahead without a PIN", async () => {
    const { user, onSubmit } = renderOn({});
    expect(screen.getByText("As Mom, on this phone.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(onSubmit).toHaveBeenCalledWith("mom", "pp_phone");
  });

  it("doesn't ask every time, but another parent's own step still asks them", () => {
    const first = renderOn({ askEveryTime: true, memberId: "mom" });
    expect(screen.queryByLabelText("Mom's PIN")).not.toBeInTheDocument();
    first.unmount();
    renderOn({ askEveryTime: true, memberId: "dad" });
    expect(screen.getByLabelText("Dad's PIN")).toBeInTheDocument();
  });

  it("asks for the PIN where only a typed one will do", () => {
    renderOn({ typedPinOnly: true });
    expect(screen.getByText("Who is it?")).toBeInTheDocument();
    expect(screen.queryByText(/As Mom/)).not.toBeInTheDocument();
  });

  it("goes ahead with a PIN typed in the last 5 minutes where only that will do", async () => {
    unlocked("pp_typed", false);
    const { user, onSubmit } = renderOn({ typedPinOnly: true });
    await user.click(screen.getByRole("button", { name: "Go" }));
    expect(onSubmit).toHaveBeenCalledWith("mom", "pp_typed");
  });

  it("asks every time, typed or not, for a step that is both", () => {
    unlocked("pp_typed", false);
    renderOn({ typedPinOnly: true, askEveryTime: true });
    expect(screen.getByText("Who is it?")).toBeInTheDocument();
  });

  it("opens a screen by itself, once", async () => {
    const { onSubmit } = renderOn({ opensOnly: true });
    await vi.waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith("mom", "pp_phone"),
    );
    // The phone renewing its pass doesn't open it again.
    act(() => unlocked("pp_phone2", true));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("opens nothing by itself on the wall, where somebody else may be standing", () => {
    useParentGraceStore.getState().end("reset");
    unlocked("pp_typed", false);
    const { onSubmit } = renderOn({ opensOnly: true });
    expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("asks for the PIN, saying why, when the screen can't open by itself", async () => {
    renderOn({
      opensOnly: true,
      onSubmit: vi.fn().mockRejectedValue(new Error("No connection.")),
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "No connection.",
    );
    expect(screen.getByRole("button", { name: "Mom" })).toBeInTheDocument();
  });
});
