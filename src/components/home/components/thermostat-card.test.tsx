import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { Thermostat } from "@/lib/types";
import { useAppStore } from "@/stores";
import { aThermostat } from "@/test/fixtures/thermostat";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import { renderWithUser, screen, waitFor } from "@/test/test-utils";
import { ThermostatCard } from "./thermostat-card";

setupMswServer();

function answer(thermostat: Thermostat): { reads: () => number } {
  let reads = 0;
  server.use(
    http.get(`${API_BASE}/thermostat`, () => {
      reads += 1;
      return HttpResponse.json({ data: thermostat, message: "" });
    }),
  );
  return { reads: () => reads };
}

describe("ThermostatCard", () => {
  beforeEach(() => {
    useAppStore.setState({ isThermostatOpen: false });
  });

  it("shows how warm it is, what the thermostat is doing, and the rooms", async () => {
    answer(aThermostat());
    renderWithUser(<ThermostatCard />);

    const card = await screen.findByRole("region", { name: "Thermostat" });
    expect(card).toHaveTextContent("69°");
    expect(card).toHaveTextContent("Heating to 71°");
    expect(card).toHaveTextContent("Bedroom 72° · Living Room 72°");
  });

  it.each([
    [{ action: "cooling", mode: "cool", target: 74 }, "Cooling to 74°"],
    [{ action: "idle" }, "Holding 71°"],
    [
      {
        mode: "auto",
        action: "idle",
        target: null,
        targetLow: 66,
        targetHigh: 75,
      },
      "Holding 66–75°",
    ],
    [
      {
        mode: "auto",
        action: "heating",
        target: null,
        targetLow: 66,
        targetHigh: 75,
      },
      "Heating to 66°",
    ],
    [
      {
        mode: "auto",
        action: "cooling",
        target: null,
        targetLow: 66,
        targetHigh: 75,
      },
      "Cooling to 75°",
    ],
    [{ mode: "off", action: "idle", target: null }, "Off"],
  ] as [Partial<Thermostat>, string][])(
    "says %j as %s",
    async (extra, text) => {
      answer(aThermostat(extra));
      renderWithUser(<ThermostatCard />);
      expect(await screen.findByText(text)).toBeInTheDocument();
    },
  );

  it("says when it is offline, and shows no old numbers", async () => {
    answer(aThermostat({ online: false, temperature: null, rooms: [] }));
    renderWithUser(<ThermostatCard />);

    const card = await screen.findByRole("region", { name: "Thermostat" });
    expect(card).toHaveTextContent("The thermostat is offline");
    expect(card).not.toHaveTextContent("°");
  });

  it("is not there for a family without a thermostat", async () => {
    const { reads } = answer(aThermostat({ enabled: false }));
    renderWithUser(<ThermostatCard />);
    await waitFor(() => expect(reads()).toBe(1));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("opens the thermostat at a tap", async () => {
    answer(aThermostat());
    const { user } = renderWithUser(<ThermostatCard />);
    await user.click(
      await screen.findByRole("button", { name: "Open the thermostat" }),
    );
    expect(useAppStore.getState().isThermostatOpen).toBe(true);
  });
});
