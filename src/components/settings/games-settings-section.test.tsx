import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { ParentSessionContext } from "@/components/chores/parent-session";
import type { FamilyMember, GameSettings } from "@/lib/types";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  fireEvent,
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
} from "@/test/test-utils";
import { GamesSettingsSection } from "./games-settings-section";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
];

const SETTINGS: GameSettings = {
  enabled: true,
  pointsPerBlock: 1,
  blockMinutes: 3,
  allowedHoursEnabled: false,
  allowedFrom: null,
  allowedUntil: null,
  dailyCapEnabled: false,
  dailyCapMinutes: null,
  choresFirst: false,
  pinToStart: false,
  maxPointsPerSession: 15,
  addTimeEnabled: true,
};

describe("GamesSettingsSection", () => {
  let saved: Array<Record<string, unknown>>;

  beforeEach(() => {
    saved = [];
    seedFamilyStore({ members: MEMBERS });
    server.use(
      http.get(`${API_BASE}/games/settings`, () =>
        HttpResponse.json({ data: SETTINGS, message: "" }),
      ),
      http.put(`${API_BASE}/games/settings`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        saved.push(body);
        return HttpResponse.json({
          data: { ...SETTINGS, ...body },
          message: "",
        });
      }),
    );
  });

  function renderUnlocked() {
    return renderWithUser(
      <ParentSessionContext.Provider
        value={{ approverMemberId: "mom", approverName: "Mom", pin: "2468" }}
      >
        <GamesSettingsSection />
      </ParentSessionContext.Provider>,
    );
  }

  it("shows the price and switches each limit on and sets it, saved as the parent who unlocked", async () => {
    const { user } = renderUnlocked();
    expect(await screen.findByLabelText("Points")).toHaveValue("1");
    expect(screen.getByLabelText("per minutes")).toHaveValue("3");

    await user.click(
      screen.getByRole("checkbox", { name: /Daily limit per kid/ }),
    );
    await user.clear(screen.getByLabelText("Minutes a day"));
    await user.type(screen.getByLabelText("Minutes a day"), "45");
    await user.click(screen.getByRole("checkbox", { name: /Allowed hours/ }));
    fireEvent.change(screen.getByLabelText("From"), {
      target: { value: "15:00" },
    });
    fireEvent.change(screen.getByLabelText("Until"), {
      target: { value: "19:30" },
    });
    await user.click(screen.getByRole("checkbox", { name: /Chores first/ }));
    expect(screen.getByLabelText("Most points a session")).toHaveValue("15");
    await user.clear(screen.getByLabelText("Most points a session"));
    await user.type(screen.getByLabelText("Most points a session"), "10");
    await user.click(
      screen.getByRole("button", { name: "Save games settings" }),
    );

    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({
      approverMemberId: "mom",
      pin: "2468",
      enabled: true,
      pointsPerBlock: 1,
      blockMinutes: 3,
      dailyCapEnabled: true,
      dailyCapMinutes: 45,
      allowedHoursEnabled: true,
      allowedFrom: "15:00",
      allowedUntil: "19:30",
      choresFirst: true,
      pinToStart: false,
      maxPointsPerSession: 10,
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Saved");
  });

  it("lets a parent switch adding time off", async () => {
    // User, 2026-12-14: off, a game just ends when its time is up.
    const { user } = renderUnlocked();
    const toggle = await screen.findByRole("checkbox", {
      name: /Add time when it runs out/,
    });
    expect(toggle).toBeChecked();
    await user.click(toggle);
    await user.click(
      screen.getByRole("button", { name: "Save games settings" }),
    );
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]).toMatchObject({ addTimeEnabled: false });
  });

  it("hides the limit fields until their switch is on", async () => {
    renderUnlocked();
    await screen.findByLabelText("Points");
    expect(screen.queryByLabelText("Minutes a day")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
  });
});
