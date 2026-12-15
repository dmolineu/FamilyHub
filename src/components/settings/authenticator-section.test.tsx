import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFamilyMembers } from "@/api";
import type { FamilyMember } from "@/lib/types";
import { useParentGraceStore } from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, seedFamilyStore } from "@/test/test-utils";
import {
  AuthenticatorAppsSection,
  AuthenticatorSection,
} from "./authenticator-section";

setupMswServer();

const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";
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
  hasPin: true,
};
const MAYA: FamilyMember = {
  id: "maya",
  name: "Maya",
  color: "teal",
  role: "KID",
};

function unlockedAs(memberId: string, name: string) {
  useParentGraceStore.getState().start({
    approverMemberId: memberId,
    approverName: name,
    pin: `pp_${memberId}`,
    expiresAt: Date.now() + 300_000,
  });
}

/** Shows what the cache says about Mom, as the profile around the section would. */
function MomsState() {
  const mom = useFamilyMembers().find((member) => member.id === "mom");
  return (
    <span>{mom?.hasAuthenticator ? "Mom's app is on" : "Mom has no app"}</span>
  );
}

describe("AuthenticatorSection (a parent's own profile)", () => {
  let sent: { path: string; body: unknown }[];

  beforeEach(() => {
    seedFamilyStore({ members: [MOM, DAD, MAYA] });
    sent = [];
    server.use(
      http.post(
        `${API_BASE}/family/members/:id/authenticator`,
        async ({ request, params }) => {
          sent.push({ path: `start ${params.id}`, body: await request.json() });
          return HttpResponse.json({
            data: {
              secret: SECRET,
              otpauthUri: `otpauth://totp/FamilyHub:Mom?secret=${SECRET}&issuer=FamilyHub`,
            },
            message: "Scan",
          });
        },
      ),
      http.post(
        `${API_BASE}/family/members/:id/authenticator/confirm`,
        async ({ request, params }) => {
          const body = (await request.json()) as { code: string };
          sent.push({ path: `confirm ${params.id}`, body });
          if (body.code !== "123456") {
            return HttpResponse.json(
              {
                message:
                  "That code doesn't match. Check the phone's clock is right and try the newest code.",
              },
              { status: 400 },
            );
          }
          return HttpResponse.json({
            data: { ...MOM, hasAuthenticator: true },
            message: "Authenticator app added",
          });
        },
      ),
      http.post(
        `${API_BASE}/family/members/:id/authenticator/remove`,
        async ({ request, params }) => {
          sent.push({
            path: `remove ${params.id}`,
            body: await request.json(),
          });
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
  });

  it("asks for the PIN on a parent's trusted phone", async () => {
    useParentGraceStore.getState().start({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_phone",
      expiresAt: Date.now() + 300_000,
      fromPhone: true,
    });
    const { user } = renderWithUser(<AuthenticatorSection memberId="mom" />);
    await user.click(screen.getByRole("button", { name: "Add an app" }));
    expect(screen.getByText("Who is adding Mom's app?")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Show the key" }),
    ).not.toBeInTheDocument();
  });

  it("adds an app: shows the key, then turns it on with a code from it", async () => {
    unlockedAs("mom", "Mom");
    const { user } = renderWithUser(
      <>
        <MomsState />
        <AuthenticatorSection memberId="mom" />
      </>,
    );

    expect(screen.getByText(/Authenticator app: off/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add an app" }));
    await user.click(
      await screen.findByRole("button", { name: "Show the key" }),
    );

    // A QR code to scan, loaded only now (it is not in the wall's first download).
    expect(
      await screen.findByRole("img", { name: "QR code for Mom's app" }),
    ).toBeInTheDocument();
    // And the key grouped in fours, for typing into the app by hand.
    expect(
      await screen.findByText("JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP"),
    ).toBeInTheDocument();
    expect(sent[0]).toEqual({
      path: "start mom",
      body: { approverMemberId: "mom", pin: "pp_mom" },
    });

    await user.type(screen.getByLabelText("Code the app shows"), "123456");
    await user.click(screen.getByRole("button", { name: "Turn on" }));

    expect(
      await screen.findByText(/Authenticator app: on/),
    ).toBeInTheDocument();
    expect(screen.getByText("Mom's app is on")).toBeInTheDocument();
    expect(screen.queryByText(/JBSW/)).not.toBeInTheDocument();
  });

  it("keeps the app off after a wrong code and says why", async () => {
    unlockedAs("mom", "Mom");
    const { user } = renderWithUser(<AuthenticatorSection memberId="mom" />);

    await user.click(screen.getByRole("button", { name: "Add an app" }));
    await user.click(
      await screen.findByRole("button", { name: "Show the key" }),
    );
    await user.type(
      await screen.findByLabelText("Code the app shows"),
      "000000",
    );
    await user.click(screen.getByRole("button", { name: "Turn on" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That code doesn't match",
    );
    expect(screen.getByText(/JBSW/)).toBeInTheDocument();
  });

  it("removes the parent's app with their PIN", async () => {
    seedFamilyStore({
      members: [{ ...MOM, hasAuthenticator: true }, DAD, MAYA],
    });
    unlockedAs("mom", "Mom");
    const { user } = renderWithUser(
      <>
        <MomsState />
        <AuthenticatorSection memberId="mom" />
      </>,
    );

    expect(screen.getByText(/Authenticator app: on/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove the app" }));
    await user.click(
      await screen.findByRole("button", { name: "Remove Mom's app" }),
    );

    expect(await screen.findByText("Mom has no app")).toBeInTheDocument();
    expect(sent).toEqual([
      { path: "remove mom", body: { approverMemberId: "mom", pin: "pp_mom" } },
    ]);
  });

  it("asks a parent without a PIN to set one first", () => {
    seedFamilyStore({ members: [{ ...MOM, hasPin: false }, DAD, MAYA] });
    renderWithUser(<AuthenticatorSection memberId="mom" />);

    expect(screen.getByText(/Set a PIN first/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add an app" }),
    ).not.toBeInTheDocument();
  });

  it("shows nothing for a kid", () => {
    const { container } = renderWithUser(
      <AuthenticatorSection memberId="maya" />,
    );

    expect(container).toBeEmptyDOMElement();
  });
});

describe("AuthenticatorAppsSection (Settings: the other parent removes a lost phone)", () => {
  it("lists the parents who have an app and lets another parent remove one", async () => {
    seedFamilyStore({
      members: [{ ...MOM, hasAuthenticator: true }, DAD, MAYA],
    });
    unlockedAs("dad", "Dad");
    const sent: unknown[] = [];
    server.use(
      http.post(
        `${API_BASE}/family/members/:id/authenticator/remove`,
        async ({ request, params }) => {
          sent.push({ id: params.id, body: await request.json() });
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );
    const { user } = renderWithUser(
      <>
        <MomsState />
        <AuthenticatorAppsSection />
      </>,
    );

    expect(screen.getByText("Mom")).toBeInTheDocument();
    expect(screen.queryByText("Dad")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove Mom's app" }));
    await user.click(
      await screen.findByRole("button", { name: "Remove Mom's app" }),
    );

    await vi.waitFor(() =>
      expect(sent).toEqual([
        { id: "mom", body: { approverMemberId: "dad", pin: "pp_dad" } },
      ]),
    );
    expect(await screen.findByText("Mom has no app")).toBeInTheDocument();
  });

  it("says so when no parent has an app", () => {
    seedFamilyStore({ members: [MOM, DAD, MAYA] });
    renderWithUser(<AuthenticatorAppsSection />);

    expect(
      screen.getByText(/No parent has added an authenticator app/),
    ).toBeInTheDocument();
  });
});
