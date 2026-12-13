import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SportsGame } from "@/lib/types";
import { useAppStore } from "@/stores";
import { useScreensaverStore } from "@/stores/screensaver-store";
import { useSportsStore } from "@/stores/sports-store";
import { seedMockSports, setupMswServer } from "@/test/mocks/server";
import {
  renderWithUser,
  screen,
  seedFamilyStore,
  waitFor,
  within,
} from "@/test/test-utils";
import { LiveGameOverlaySlot } from "./live-game-overlay-slot";

let phone = false;
vi.mock("@/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/hooks")>();
  return { ...actual, useIsMobile: () => phone };
});

setupMswServer();

const MIN = 60 * 1000;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

function game(id: string, extra: Partial<SportsGame> = {}): SportsGame {
  return {
    id,
    providerGameId: id,
    league: "NBA",
    startAt: ago(60 * MIN),
    timeTbd: false,
    home: {
      teamId: "10",
      name: "Golden State Warriors",
      abbreviation: "GSW",
      score: 99,
      logoUrl: null,
    },
    away: {
      teamId: "5",
      name: "Chicago Bulls",
      abbreviation: "CHI",
      score: 101,
      logoUrl: null,
    },
    venue: null,
    broadcasts: [],
    state: "LIVE",
    detail: "Q4",
    followedTeamIds: ["f-chi"],
    color: null,
    memberIds: [],
    hideScores: false,
    clock: "0:58",
    situation: ["Bonus: CHI, GSW"],
    finalAt: null,
    updatedAt: ago(10 * 1000),
    ...extra,
  };
}

const cards = () =>
  screen.queryAllByRole("region", { name: /^Live: |^Final: / });

describe("LiveGameOverlay", () => {
  beforeEach(() => {
    seedFamilyStore({ name: "F", members: [] });
    useSportsStore.setState({ revealedGameIds: [], dismissedGameIds: [] });
    useScreensaverStore.setState({
      isActive: false,
      night: { enabled: false, from: "22:00", to: "06:30" },
    });
    useAppStore.setState({ activeModule: "calendar" });
  });
  afterEach(() => {
    useScreensaverStore.setState({ isActive: false });
    phone = false;
  });

  it("sits above a phone's bottom nav, so it never covers More (e2e, 2026-12-13)", async () => {
    phone = true;
    seedMockSports({ live: [game("g1")] });
    renderWithUser(<LiveGameOverlaySlot />);
    const stack = await screen.findByRole("complementary", {
      name: "Live games",
    });
    expect(stack.style.bottom).toContain("5.5rem");
  });

  it("shows nothing while no followed game is on", async () => {
    seedMockSports({ live: [] });
    renderWithUser(<LiveGameOverlaySlot />);
    // Give the query a moment to answer.
    await waitFor(() => expect(cards()).toHaveLength(0));
  });

  it("shows a live game's score, period, clock and essentials", async () => {
    seedMockSports({ live: [game("g1")] });
    renderWithUser(<LiveGameOverlaySlot />);

    const card = await screen.findByRole("region", {
      name: "Live: Chicago Bulls 101, Golden State Warriors 99, Q4",
    });
    expect(card).toHaveTextContent("CHI");
    expect(card).toHaveTextContent("101");
    expect(card).toHaveTextContent("99");
    expect(within(card).getByText("Q4")).toBeInTheDocument();
    expect(within(card).getByText("0:58")).toBeInTheDocument();
    expect(within(card).getByText("Bonus: CHI, GSW")).toBeInTheDocument();
    // Fresh data does not say how old it is.
    expect(card).not.toHaveTextContent(/updated/i);
  });

  it("leaves out games that have not started, and says when data is old", async () => {
    seedMockSports({
      live: [
        game("soon", { state: "SCHEDULED", startAt: ago(-10 * MIN) }),
        game("stale", { updatedAt: ago(5 * MIN) }),
      ],
    });
    renderWithUser(<LiveGameOverlaySlot />);
    const card = await screen.findByRole("region", { name: /^Live: / });
    expect(cards()).toHaveLength(1);
    expect(card).toHaveTextContent(/updated 5 min ago/i);
  });

  it("keeps a final game's card, marked Final", async () => {
    seedMockSports({
      live: [
        game("done", {
          state: "FINAL",
          detail: "Final",
          clock: null,
          situation: [],
          finalAt: ago(5 * MIN),
        }),
      ],
    });
    renderWithUser(<LiveGameOverlaySlot />);
    const card = await screen.findByRole("region", { name: /^Final: / });
    expect(within(card).getByText("Final")).toBeInTheDocument();
  });

  it("stacks several games newest first and folds the rest into +N more", async () => {
    seedMockSports({
      live: [
        game("a", {
          startAt: ago(200 * MIN),
          home: { ...game("x").home, name: "Team A" },
        }),
        game("b", {
          startAt: ago(100 * MIN),
          home: { ...game("x").home, name: "Team B" },
        }),
        game("c", {
          startAt: ago(50 * MIN),
          home: { ...game("x").home, name: "Team C" },
        }),
        game("d", {
          startAt: ago(20 * MIN),
          home: { ...game("x").home, name: "Team D" },
        }),
      ],
    });
    const { user } = renderWithUser(<LiveGameOverlaySlot />);
    await screen.findByRole("region", { name: /Team D/ });

    const shown = cards();
    expect(shown).toHaveLength(3);
    expect(shown[0]).toHaveAccessibleName(/Team D/);
    expect(shown[2]).toHaveAccessibleName(/Team B/);

    await user.click(screen.getByRole("button", { name: "+1 more" }));
    expect(useAppStore.getState().activeModule).toBe("sports");
  });

  it("closes one game for the rest of it on this device", async () => {
    seedMockSports({
      live: [game("g1"), game("g2", { startAt: ago(30 * MIN) })],
    });
    const { user } = renderWithUser(<LiveGameOverlaySlot />);
    await waitFor(() => expect(cards()).toHaveLength(2));

    const [newest] = cards();
    await user.click(within(newest).getByRole("button", { name: /close/i }));

    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(useSportsStore.getState().dismissedGameIds).toEqual(["g2"]);
  });

  it("forgets a closed game once it has left the list", async () => {
    useSportsStore.setState({ dismissedGameIds: ["gone", "g1"] });
    seedMockSports({ live: [game("g1")] });
    renderWithUser(<LiveGameOverlaySlot />);
    await waitFor(() =>
      expect(useSportsStore.getState().dismissedGameIds).toEqual(["g1"]),
    );
    expect(cards()).toHaveLength(0);
  });

  it("hides a hidden-score team's score but still says the game is on", async () => {
    seedMockSports({ live: [game("g1", { hideScores: true })] });
    renderWithUser(<LiveGameOverlaySlot />);
    const card = await screen.findByRole("region", {
      name: "Live: Chicago Bulls at Golden State Warriors, score hidden, Q4",
    });
    expect(card).not.toHaveTextContent("101");
    expect(within(card).getByText(/score hidden/i)).toBeInTheDocument();
  });

  it("opens the Sports page when a card is tapped", async () => {
    seedMockSports({ live: [game("g1")] });
    const { user } = renderWithUser(<LiveGameOverlaySlot />);
    const card = await screen.findByRole("region", { name: /^Live: / });
    await user.click(
      within(card).getByRole("button", { name: /open sports/i }),
    );
    expect(useAppStore.getState().activeModule).toBe("sports");
  });

  it("sits over the screensaver, but not during its night blackout", async () => {
    seedMockSports({ live: [game("g1")] });
    useScreensaverStore.setState({ isActive: true });
    const { unmount } = renderWithUser(<LiveGameOverlaySlot />);
    const stack = await screen.findByRole("complementary", {
      name: "Live games",
    });
    expect(stack.className).toContain("z-[205]");
    unmount();

    // Night all day long: from 00:00 to 23:59.
    useScreensaverStore.setState({
      isActive: true,
      night: { enabled: true, from: "00:00", to: "23:59" },
    });
    renderWithUser(<LiveGameOverlaySlot />);
    await waitFor(() => expect(cards()).toHaveLength(0));
  });

  it("stays under dialogs while the screensaver is off", async () => {
    seedMockSports({ live: [game("g1")] });
    renderWithUser(<LiveGameOverlaySlot />);
    const stack = await screen.findByRole("complementary", {
      name: "Live games",
    });
    expect(stack.className).toContain("z-40");
  });
});
