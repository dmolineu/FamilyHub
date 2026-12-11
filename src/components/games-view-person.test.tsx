import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type {
  ChorePoints,
  FamilyMember,
  GameSession,
  GameSettings,
} from "@/lib/types";
import { useThemeStore } from "@/stores/theme-store";
import { API_BASE, server, setupMswServer } from "@/test/mocks/server";
import {
  act,
  renderWithUser,
  screen,
  seedFamilyStore,
} from "@/test/test-utils";
import { GamesView } from "./games-view";

setupMswServer();

/**
 * Games with someone's profile showing (their face tapped in the header): the hub
 * knows who is playing, so it skips "Who is playing?" (user, 2026-12-11).
 */

const MEMBERS: FamilyMember[] = [
  { id: "mom", name: "Mom", color: "coral", role: "PARENT", hasPin: true },
  { id: "maya", name: "Maya", color: "teal", role: "KID", hasPin: false },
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
};

function show(memberId: string | null) {
  useThemeStore.getState().showPerson(
    memberId
      ? {
          memberId,
          selection: { kind: "builtin", id: "midnight" },
          lastActiveAt: Date.now(),
        }
      : null,
  );
}

describe("GamesView with someone's profile showing", () => {
  let active: GameSession[];

  beforeEach(() => {
    active = [];
    const points: ChorePoints[] = [
      { memberId: "mom", memberName: "Mom", role: "PARENT", points: 0 },
      { memberId: "maya", memberName: "Maya", role: "KID", points: 12 },
    ];
    seedFamilyStore({ members: MEMBERS, timezone: "America/Los_Angeles" });
    show(null);
    server.use(
      http.get(`${API_BASE}/games/settings`, () =>
        HttpResponse.json({ data: SETTINGS, message: "" }),
      ),
      http.get(`${API_BASE}/games/sessions/active`, () =>
        HttpResponse.json({ data: active, message: "" }),
      ),
      http.get(`${API_BASE}/games/scores`, () =>
        HttpResponse.json({ data: [], message: "" }),
      ),
      http.get(`${API_BASE}/chores/points`, () =>
        HttpResponse.json({ data: points, message: "" }),
      ),
      http.get(`${API_BASE}/rewards`, () =>
        HttpResponse.json({ data: { rewards: [], waiting: [] }, message: "" }),
      ),
    );
  });

  it("asks who is playing when nobody's profile is showing", async () => {
    renderWithUser(<GamesView />);

    expect(await screen.findByText("Who is playing?")).toBeInTheDocument();
  });

  it("goes straight to the shown person's time and points", async () => {
    show("maya");
    renderWithUser(<GamesView />);

    expect(await screen.findByText("Maya has 12 points")).toBeInTheDocument();
    expect(screen.queryByText("Who is playing?")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /30 minutes, 10 points/ }),
    ).toBeEnabled();
  });

  it("goes straight to the games when the shown person still has time", async () => {
    show("maya");
    active = [
      {
        id: "s1",
        memberId: "maya",
        memberName: "Maya",
        minutes: 15,
        points: 5,
        game: null,
        startedAt: new Date(Date.now() - 1000).toISOString(),
        endsAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      },
    ];
    renderWithUser(<GamesView />);

    expect(
      await screen.findByText(/Maya has 10 minutes left/),
    ).toBeInTheDocument();
    expect(screen.queryByText("Who is playing?")).not.toBeInTheDocument();
  });

  it("still lets someone else play: 'Someone else' opens the whole list", async () => {
    show("maya");
    const { user } = renderWithUser(<GamesView />);
    await screen.findByText("Maya has 12 points");

    await user.click(screen.getByRole("button", { name: /Someone else/ }));

    expect(await screen.findByText("Who is playing?")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Mom/ }));
    expect(await screen.findByText("Mom has 0 points")).toBeInTheDocument();
  });

  it("follows a different face tapped while Games is open", async () => {
    show("maya");
    renderWithUser(<GamesView />);
    await screen.findByText("Maya has 12 points");

    act(() => show("mom"));

    expect(await screen.findByText("Mom has 0 points")).toBeInTheDocument();
  });

  it("goes back to the whole list when the family button is tapped", async () => {
    show("maya");
    renderWithUser(<GamesView />);
    await screen.findByText("Maya has 12 points");

    act(() => show(null));

    expect(await screen.findByText("Who is playing?")).toBeInTheDocument();
  });

  it("asks who is playing when the shown person has left the family", async () => {
    show("gone");
    renderWithUser(<GamesView />);

    expect(await screen.findByText("Who is playing?")).toBeInTheDocument();
  });
});
