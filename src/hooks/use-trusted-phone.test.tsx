import { act, configure, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember } from "@/lib/types";
import {
  useDeviceOwnerStore,
  useParentGraceStore,
  useTrustedPhoneStore,
} from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { render, seedFamilyStore } from "@/test/test-utils";
import { useTrustedPhone } from "./use-trusted-phone";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "dad", name: "Dad", color: "green", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID" },
];
const TRUST = { id: "p1", token: "tp_secret", memberId: "mom" };

function Phone({ enabled = true }: { enabled?: boolean }) {
  useTrustedPhone(enabled);
  return null;
}

const grace = () => useParentGraceStore.getState().grace;
const trust = () => useTrustedPhoneStore.getState();

function typePin(id = "mom", name = "Mom") {
  act(() =>
    useParentGraceStore.getState().start({
      approverMemberId: id,
      approverName: name,
      pin: `pp_typed_${id}`,
      expiresAt: Date.now() + 300_000,
    }),
  );
}

const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));

describe("useTrustedPhone", () => {
  let trusted: Array<string | null>;
  let unlocks: string[];
  let removed: string[];
  let unlockStatus: number;
  let lifetimeMs: number;

  beforeEach(() => {
    trusted = [];
    unlocks = [];
    removed = [];
    unlockStatus = 200;
    lifetimeMs = 300_000;
    seedFamilyStore({ members: MEMBERS });
    useParentGraceStore.getState().end("reset");
    trust().clear();
    useDeviceOwnerStore.setState({ ownerMemberId: "mom" });
    server.use(
      http.post(`${API_BASE}/family/trusted-phones`, ({ request }) => {
        trusted.push(request.headers.get("X-Parent-Pass"));
        return HttpResponse.json({ data: TRUST, message: "" }, { status: 201 });
      }),
      http.post(
        `${API_BASE}/family/trusted-phones/unlock`,
        async ({ request }) => {
          unlocks.push(((await request.json()) as { token: string }).token);
          if (unlockStatus !== 200) {
            return HttpResponse.json(
              { message: "This phone isn't trusted any more. Enter a PIN." },
              { status: unlockStatus },
            );
          }
          return HttpResponse.json({
            data: {
              pass: `pp_phone${unlocks.length}`,
              expiresAt: new Date(Date.now() + lifetimeMs).toISOString(),
            },
            message: "",
          });
        },
      ),
      http.delete(`${API_BASE}/family/trusted-phones/:id`, ({ params }) => {
        removed.push(String(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
  });

  afterEach(() => {
    useParentGraceStore.getState().end("reset");
    trust().clear();
    useDeviceOwnerStore.setState({ ownerMemberId: null });
  });

  it("one PIN from the phone's owner makes it trusted, and then unlocks it", async () => {
    render(<Phone />);
    await settle();
    expect(trusted).toEqual([]);

    typePin();

    await waitFor(() => expect(grace()?.fromPhone).toBe(true));
    expect(trusted).toEqual(["pp_typed_mom"]);
    expect(trust().phone).toEqual(TRUST);
    expect(unlocks).toEqual(["tp_secret"]);
    expect(grace()).toMatchObject({
      approverMemberId: "mom",
      approverName: "Mom",
      pin: "pp_phone1",
    });
  });

  it("another parent's PIN, or a shared wall, makes nothing trusted", async () => {
    render(<Phone />);
    typePin("dad", "Dad");
    await settle();
    act(() => useDeviceOwnerStore.setState({ ownerMemberId: null }));
    typePin();
    await settle();

    expect(trusted).toEqual([]);
    expect(trust().phone).toBeNull();
  });

  it("is unlocked from the start once trusted, and renews in time", async () => {
    trust().trust(TRUST);
    lifetimeMs = 60_150; // renewed a minute before the end: after 150 ms here
    render(<Phone />);

    await waitFor(() => expect(grace()?.pin).toBe("pp_phone1"));
    lifetimeMs = 300_000;
    await waitFor(() => expect(grace()?.pin).toBe("pp_phone2"));
    await settle();
    expect(unlocks).toHaveLength(2);
  });

  it("does nothing while signed out", async () => {
    trust().trust(TRUST);
    render(<Phone enabled={false} />);
    await settle();
    expect(unlocks).toEqual([]);
  });

  it("stays locked after Lock until the owner types the PIN again", async () => {
    trust().trust(TRUST);
    render(<Phone />);
    await waitFor(() => expect(grace()).not.toBeNull());

    act(() => useParentGraceStore.getState().end(null));
    await settle();
    expect(grace()).toBeNull();
    expect(unlocks).toHaveLength(1);

    typePin("dad", "Dad");
    await settle();
    expect(trust().paused).toBe(true);
    typePin();
    await waitFor(() => expect(grace()?.fromPhone).toBe(true));
    expect(trusted).toEqual([]);
  });

  it("forgets a trust the server has ended, and the next PIN renews it", async () => {
    trust().trust(TRUST);
    unlockStatus = 403;
    render(<Phone />);
    await waitFor(() => expect(trust().phone).toBeNull());
    expect(grace()).toBeNull();

    unlockStatus = 200;
    typePin();
    await waitFor(() => expect(grace()?.fromPhone).toBe(true));
    expect(trusted).toEqual(["pp_typed_mom"]);
  });

  it("keeps the trust when the server just can't be reached", async () => {
    trust().trust(TRUST);
    unlockStatus = 503;
    render(<Phone />);
    await waitFor(() => expect(unlocks).toHaveLength(1));
    await settle();
    expect(trust().phone).toEqual(TRUST);
  });

  it("giving the phone to the shared wall, or someone else, ends the trust", async () => {
    trust().trust(TRUST);
    render(<Phone />);
    await waitFor(() => expect(grace()).not.toBeNull());

    act(() => useDeviceOwnerStore.setState({ ownerMemberId: null }));

    await waitFor(() => expect(removed).toEqual(["p1"]));
    expect(trust().phone).toBeNull();
    expect(grace()).toBeNull();
  });

  it("asks the server for nothing as the old owner when the phone is someone else's now", async () => {
    trust().trust(TRUST);
    useDeviceOwnerStore.setState({ ownerMemberId: "dad" });
    render(<Phone />);
    await waitFor(() => expect(removed).toEqual(["p1"]));
    await settle();
    expect(unlocks).toEqual([]);
    expect(grace()).toBeNull();
  });

  it("trusts the phone once per typed PIN, also when React runs effects twice", async () => {
    typePin();
    // As main.tsx does; React repeats effects only when the whole app is strict.
    configure({ reactStrictMode: true });
    render(<Phone />);
    configure({ reactStrictMode: false });
    await waitFor(() => expect(trust().phone).not.toBeNull());
    await settle();
    expect(trusted).toHaveLength(1);
  });
});
