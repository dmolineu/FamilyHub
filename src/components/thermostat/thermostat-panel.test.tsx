import { act } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FamilyMember, Thermostat } from "@/lib/types";
import { useParentGraceStore } from "@/stores";
import { aThermostat } from "@/test/fixtures/thermostat";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { ThermostatPanel } from "./thermostat-panel";

setupMswServer();

const MOM: FamilyMember = {
  id: "mom",
  name: "Mom",
  color: "coral",
  role: "PARENT",
  hasPin: true,
};

const CANCEL_HOLD = "Cancel hold, follow ecobee schedule";

interface Sent {
  what: string;
  body: unknown;
  pass: string | null;
}

/** A thermostat that does what it is told, unless `refuse` says why not. */
function setUp(extra: Partial<Thermostat> = {}, refuse: string | null = null) {
  let now = aThermostat(extra);
  const sent: Sent[] = [];
  server.use(
    http.get(`${API_BASE}/thermostat`, () =>
      HttpResponse.json({ data: now, message: "" }),
    ),
    http.post(`${API_BASE}/thermostat/:what`, async ({ params, request }) => {
      const body = (await request.json()) as Record<string, never>;
      sent.push({
        what: String(params.what),
        body,
        pass: request.headers.get("X-Parent-Pass"),
      });
      if (refuse) {
        return HttpResponse.json({ message: refuse }, { status: 400 });
      }
      const { low, high, ...rest } = body;
      now = {
        ...now,
        ...rest,
        ...(low ? { targetLow: low, targetHigh: high } : {}),
      };
      return HttpResponse.json({ data: now, message: "" });
    }),
  );
  return sent;
}

function unlock() {
  useParentGraceStore.getState().start({
    approverMemberId: "mom",
    approverName: "Mom",
    pin: "pp_mom",
    expiresAt: Date.now() + 300_000,
  });
}

describe("ThermostatPanel", () => {
  beforeEach(() => {
    seedFamilyStore({ members: [MOM] });
  });

  afterEach(() => {
    useParentGraceStore.getState().end(null);
  });

  it("shows every reading to anyone", async () => {
    setUp({ rooms: [{ name: "Attic", temperature: null }] });
    renderWithUser(<ThermostatPanel />);

    expect(await screen.findByText("69°")).toBeInTheDocument();
    expect(screen.getByText("Heating to 71°")).toBeInTheDocument();
    expect(screen.getByText("55% humidity")).toBeInTheDocument();
    expect(screen.getByText("On hold at 71°, set by hand")).toBeInTheDocument();
    const attic = screen.getByText("Attic").closest("li");
    expect(attic).toHaveTextContent("No reading");
  });

  it("sends the new target once, after the taps", async () => {
    unlock();
    const sent = setUp();
    const { user } = renderWithUser(<ThermostatPanel />);
    const cooler = await screen.findByRole("button", { name: "Cooler" });
    expect(screen.getByRole("button", { name: "Set to 71°" })).toBeDisabled();
    await user.click(cooler);
    await user.click(cooler);
    expect(sent).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Set to 69°" }));

    expect(await screen.findByText("Heating to 69°")).toBeInTheDocument();
    expect(sent).toEqual([
      { what: "target", body: { target: 69 }, pass: "pp_mom" },
    ]);
    expect(screen.getByRole("button", { name: "Set to 69°" })).toBeDisabled();
  });

  it.each([
    ["heat", 71.5, "Warmer", "Set to 72°"],
    ["heat", 55.5, "Cooler", "Set to 55°"],
    ["cool", 82.5, "Warmer", "Set to 83°"],
    ["cool", 70.5, "Cooler", "Set to 70°"],
  ])("in %s at %d, %s stops at its limit", async (mode, target, way, set) => {
    setUp({ mode, target });
    const { user } = renderWithUser(<ThermostatPanel />);
    await user.click(await screen.findByRole("button", { name: way }));
    expect(screen.getByRole("button", { name: set })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: way })).toBeDisabled();
    const back = way === "Warmer" ? "Cooler" : "Warmer";
    expect(screen.getByRole("button", { name: back })).toBeEnabled();
  });

  it("gives each end of auto its own limits", async () => {
    setUp({ mode: "auto", target: null, targetLow: 72, targetHigh: 83 });
    renderWithUser(<ThermostatPanel />);
    const heat = await screen.findByRole("group", { name: "Heat to" });
    const cool = screen.getByRole("group", { name: "Cool to" });
    expect(within(heat).getByRole("button", { name: "Warmer" })).toBeDisabled();
    expect(within(cool).getByRole("button", { name: "Warmer" })).toBeDisabled();
    expect(within(cool).getByRole("button", { name: "Cooler" })).toBeEnabled();
  });

  it("comes back inside the limits when the thermostat was set outside them", async () => {
    setUp({ target: 52 });
    const { user } = renderWithUser(<ThermostatPanel />);
    expect(
      await screen.findByRole("button", { name: "Cooler" }),
    ).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Warmer" }));
    expect(
      screen.getByRole("button", { name: "Set to 55°" }),
    ).toBeInTheDocument();
  });

  it("sets both ends of auto", async () => {
    unlock();
    const sent = setUp({
      mode: "auto",
      target: null,
      targetLow: 66,
      targetHigh: 75,
    });
    const { user } = renderWithUser(<ThermostatPanel />);
    const heat = await screen.findByRole("group", { name: "Heat to" });
    expect(
      screen.getByRole("button", { name: "Set to 66–75°" }),
    ).toBeDisabled();
    await user.click(within(heat).getByRole("button", { name: "Warmer" }));
    const cool = screen.getByRole("group", { name: "Cool to" });
    await user.click(within(cool).getByRole("button", { name: "Cooler" }));
    await user.click(screen.getByRole("button", { name: "Set to 67–74°" }));

    await waitFor(() =>
      expect(sent).toEqual([
        { what: "target", body: { low: 67, high: 74 }, pass: "pp_mom" },
      ]),
    );
  });

  it("asks for a parent's PIN before a change, and sends nothing until then", async () => {
    const sent = setUp();
    const { user } = renderWithUser(<ThermostatPanel />);
    await user.click(await screen.findByRole("button", { name: "Cool" }));

    expect(
      await screen.findByText("Who is changing the thermostat?"),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      await screen.findByRole("button", { name: "Cool" }),
    ).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it("makes the change once the PIN is right", async () => {
    server.use(
      http.post(`${API_BASE}/family/unlock`, () =>
        HttpResponse.json({
          data: {
            pass: "pp_typed",
            expiresAt: new Date(Date.now() + 300_000).toISOString(),
          },
          message: "",
        }),
      ),
    );
    const sent = setUp();
    const { user } = renderWithUser(<ThermostatPanel />);
    await user.click(await screen.findByRole("button", { name: "Cool" }));
    await screen.findByText("Who is changing the thermostat?");
    const mom = screen.queryByRole("button", { name: /Mom/ });
    if (mom) await user.click(mom);
    for (const digit of ["2", "4", "6", "8"]) {
      await user.click(await screen.findByRole("button", { name: digit }));
    }

    await waitFor(() =>
      expect(sent).toEqual([
        { what: "mode", body: { mode: "cool" }, pass: "pp_typed" },
      ]),
    );
    expect(await screen.findByRole("button", { name: "Cool" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("switches comfort settings and goes back to the schedule", async () => {
    unlock();
    const sent = setUp();
    const { user } = renderWithUser(<ThermostatPanel />);
    await user.click(await screen.findByRole("button", { name: "Away" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Away" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    await user.click(screen.getByRole("button", { name: CANCEL_HOLD }));
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent.map((s) => s.body)).toEqual([
      { preset: "away" },
      { preset: "schedule" },
    ]);
  });

  it("reads once more after a change, for what the thermostat settles on", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      unlock();
      setUp();
      const { user } = renderWithUser(<ThermostatPanel />);
      await user.click(
        await screen.findByRole("button", { name: CANCEL_HOLD }),
      );
      server.use(
        http.get(`${API_BASE}/thermostat`, () =>
          HttpResponse.json({
            data: aThermostat({ target: 66, preset: "sleep" }),
            message: "",
          }),
        ),
      );
      await act(() => vi.advanceTimersByTimeAsync(6_000));
      expect(await screen.findByText("Heating to 66°")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("says what an auto hold keeps", async () => {
    setUp({ mode: "auto", target: null, targetLow: 66, targetHigh: 75 });
    renderWithUser(<ThermostatPanel />);
    expect(
      await screen.findByText("On hold at 66–75°, set by hand"),
    ).toBeInTheDocument();
  });

  it("has no hold to cancel while it follows the schedule", async () => {
    setUp({ preset: "SuperOffPeak" });
    renderWithUser(<ThermostatPanel />);
    expect(await screen.findByText("SuperOffPeak")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: CANCEL_HOLD })).toBeDisabled();
    expect(screen.queryByText(/On hold/)).not.toBeInTheDocument();
  });

  // Home, Away and Sleep can be the schedule's own or held; the reading doesn't say.
  it.each(["temp", "vacation", "away_indefinitely", "away", null])(
    "can cancel the hold when the setting is %s",
    async (preset) => {
      setUp({ preset });
      renderWithUser(<ThermostatPanel />);
      expect(
        await screen.findByRole("button", { name: CANCEL_HOLD }),
      ).toBeEnabled();
    },
  );

  it("disables Set again when the taps return to the target", async () => {
    setUp();
    const { user } = renderWithUser(<ThermostatPanel />);
    await user.click(await screen.findByRole("button", { name: "Cooler" }));
    expect(screen.getByRole("button", { name: "Set to 70°" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Warmer" }));
    expect(screen.getByRole("button", { name: "Set to 71°" })).toBeDisabled();
  });

  it("offers only the modes the equipment has", async () => {
    setUp({ modes: ["heat", "off"] });
    renderWithUser(<ThermostatPanel />);
    expect(
      await screen.findByRole("button", { name: "Heat" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cool" }),
    ).not.toBeInTheDocument();
  });

  it("has no target while it is off", async () => {
    setUp({ mode: "off", target: null, action: "idle" });
    renderWithUser(<ThermostatPanel />);
    expect(
      await screen.findByText(
        "Choose heat, cool or auto to set a temperature.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Warmer" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set" })).toBeDisabled();
  });

  it("says why when a change is refused", async () => {
    unlock();
    setUp({}, "Choose a temperature from 55 to 72 °F for heating.");
    const { user } = renderWithUser(<ThermostatPanel />);
    await user.click(await screen.findByRole("button", { name: "Warmer" }));
    await user.click(screen.getByRole("button", { name: "Set to 72°" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Choose a temperature from 55 to 72 °F for heating.",
    );
  });

  it("offers nothing to change while it is offline", async () => {
    setUp({ online: false, temperature: null, rooms: [], modes: [] });
    renderWithUser(<ThermostatPanel />);
    expect(
      await screen.findByText("The thermostat is offline"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
