import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useParentGraceStore } from "./parent-grace-store";
import { useTrustedPhoneStore } from "./trusted-phone-store";

const TRUST = { id: "p1", token: "tp_secret", memberId: "mom" };

function start(pin: string, fromPhone = false, approverMemberId = "mom") {
  useParentGraceStore.getState().start({
    approverMemberId,
    approverName: approverMemberId,
    pin,
    expiresAt: Date.now() + 300_000,
    fromPhone,
  });
}

const state = () => useParentGraceStore.getState();

describe("a trusted phone's unlock", () => {
  beforeEach(() => {
    state().end("reset");
    useTrustedPhoneStore.getState().clear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("doesn't end from idling or after 5 minutes: the phone renews it", () => {
    vi.useFakeTimers();
    start("pp_phone", true);
    vi.advanceTimersByTime(10 * 60_000);
    expect(state().grace?.pin).toBe("pp_phone");
  });

  it("keeps a PIN typed on it beside it, for the steps that want one", () => {
    start("pp_phone", true);
    start("pp_typed");
    expect(state().grace?.pin).toBe("pp_phone");
    expect(state().typed?.pin).toBe("pp_typed");
    // A renewal keeps it, and it counts when the phone's own pass comes second.
    start("pp_phone2", true);
    expect(state().typed?.pin).toBe("pp_typed");
    state().end("reset");
    expect(state().typed).toBeNull();
    start("pp_first");
    expect(state().typed?.pin).toBe("pp_first");
    start("pp_phone", true);
    expect(state().grace?.pin).toBe("pp_phone");
    expect(state().typed?.pin).toBe("pp_first");
  });

  it("gives way to another parent's PIN", () => {
    start("pp_phone", true);
    start("pp_dad", false, "dad");
    expect(state().grace?.pin).toBe("pp_dad");
  });

  it("Lock pauses the trust until the next PIN; other endings don't", () => {
    useTrustedPhoneStore.getState().trust(TRUST);
    start("pp_phone", true);
    state().end("The unlock has ended.");
    expect(useTrustedPhoneStore.getState().paused).toBe(false);
    start("pp_phone", true);
    state().end(null);
    expect(useTrustedPhoneStore.getState().paused).toBe(true);
    expect(useTrustedPhoneStore.getState().phone).toEqual(TRUST);
    useTrustedPhoneStore.getState().resume();
    expect(useTrustedPhoneStore.getState().paused).toBe(false);
  });
});
