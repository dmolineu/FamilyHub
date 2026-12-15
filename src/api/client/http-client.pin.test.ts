import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useParentGraceStore, usePinPromptStore } from "@/stores";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { httpClient } from "./http-client";

setupMswServer();

function start(pin: string, fromPhone = false) {
  useParentGraceStore.getState().start({
    approverMemberId: "mom",
    approverName: "Mom",
    pin,
    expiresAt: Date.now() + 300_000,
    fromPhone,
  });
}

/** Steps the server keeps behind a typed PIN, called from a trusted phone. */
describe("a step that wants a typed PIN", () => {
  let passes: Array<string | null>;
  let bodies: unknown[];
  let code: string | undefined;

  beforeEach(() => {
    passes = [];
    bodies = [];
    code = "PIN_REQUIRED";
    start("pp_phone", true);
    server.use(
      http.post(`${API_BASE}/family/members`, async ({ request }) => {
        const pass = request.headers.get("X-Parent-Pass");
        passes.push(pass);
        bodies.push(await request.json());
        return pass === "pp_typed"
          ? HttpResponse.json({ data: "added" })
          : HttpResponse.json(
              { message: "A PIN, please.", code },
              { status: 403 },
            );
      }),
    );
  });

  afterEach(() => {
    usePinPromptStore.getState().answer(false);
    usePinPromptStore.setState({ hosted: false });
    useParentGraceStore.getState().end("reset");
  });

  const add = () => httpClient.post("/family/members", { name: "Leo" });

  it("asks once, then does the step with that PIN's pass", async () => {
    usePinPromptStore.setState({ hosted: true });
    const result = add();
    await vi.waitFor(() =>
      expect(usePinPromptStore.getState().asking).toBe(true),
    );
    start("pp_typed");
    usePinPromptStore.getState().answer(true);

    await expect(result).resolves.toEqual({ data: "added" });
    expect(passes).toEqual(["pp_phone", "pp_typed"]);
    expect(bodies[1]).toEqual({ name: "Leo" });
    expect(usePinPromptStore.getState().asking).toBe(false);
  });

  it("uses a PIN typed in the last 5 minutes without asking", async () => {
    usePinPromptStore.setState({ hosted: true });
    start("pp_typed");
    await expect(add()).resolves.toEqual({ data: "added" });
    expect(passes).toEqual(["pp_phone", "pp_typed"]);
  });

  it("fails as before when the parent cancels", async () => {
    usePinPromptStore.setState({ hosted: true });
    const result = add();
    await vi.waitFor(() =>
      expect(usePinPromptStore.getState().asking).toBe(true),
    );
    usePinPromptStore.getState().answer(false);
    await expect(result).rejects.toThrow("A PIN, please.");
    expect(passes).toHaveLength(1);
  });

  it("doesn't hang where nothing can ask, or ask for other refusals", async () => {
    await expect(add()).rejects.toThrow("A PIN, please.");
    usePinPromptStore.setState({ hosted: true });
    code = undefined;
    await expect(add()).rejects.toThrow("A PIN, please.");
    expect(usePinPromptStore.getState().asking).toBe(false);
    expect(passes).toHaveLength(2);
  });

  it("says what went wrong when the step fails for another reason", async () => {
    usePinPromptStore.setState({ hosted: true });
    start("pp_typed");
    server.use(
      http.post(`${API_BASE}/family/members`, ({ request }) =>
        request.headers.get("X-Parent-Pass") === "pp_typed"
          ? HttpResponse.json(
              { message: "That name is taken." },
              { status: 409 },
            )
          : HttpResponse.json(
              { message: "A PIN, please.", code },
              { status: 403 },
            ),
      ),
    );
    await expect(add()).rejects.toThrow("That name is taken.");
    expect(usePinPromptStore.getState().asking).toBe(false);
  });

  it("asks again when the PIN typed earlier is refused too", async () => {
    usePinPromptStore.setState({ hosted: true });
    start("pp_old");
    const result = add();
    await vi.waitFor(() =>
      expect(usePinPromptStore.getState().asking).toBe(true),
    );
    expect(passes).toEqual(["pp_phone", "pp_old"]);
    start("pp_typed");
    usePinPromptStore.getState().answer(true);
    await expect(result).resolves.toEqual({ data: "added" });
    expect(passes).toEqual(["pp_phone", "pp_old", "pp_typed"]);
  });
});
