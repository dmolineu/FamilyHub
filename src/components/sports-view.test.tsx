import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import type { FamilyMember, FollowedTeam, SportsGame } from "@/lib/types";
import { useSportsStore } from "@/stores/sports-store";
import {
  API_BASE,
  seedMockSports,
  server,
  setupMswServer,
} from "@/test/mocks/server";
import {
  act,
  renderWithUser,
  screen,
  seedFamilyStore,
  within,
} from "@/test/test-utils";
import { SportsView } from "./sports-view";

setupMswServer();

const MEMBERS: FamilyMember[] = [
  { id: "dad", name: "Dad", color: "coral" },
  { id: "zakai", name: "Zakai", color: "teal" },
];

function team(
  id: string,
  providerTeamId: string,
  name: string,
  memberIds: string[],
  extra: Partial<FollowedTeam> = {},
): FollowedTeam {
  return {
    id,
    league: "NFL",
    providerTeamId,
    name,
    shortName: name.split(" ").at(-1) ?? name,
    abbreviation: null,
    logoUrl: null,
    color: null,
    showOnCalendar: true,
    hideScores: false,
    memberIds,
    ...extra,
  };
}

const CHIEFS = team("t-kc", "KC", "Kansas City Chiefs", ["zakai"]);
const BEARS = team("t-chi", "CHI", "Chicago Bears", ["zakai", "dad"], {
  hideScores: true,
});

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const at = (offset: number) => new Date(Date.now() + offset).toISOString();

function game(
  id: string,
  followed: FollowedTeam,
  startAt: string,
  state: SportsGame["state"],
  ours: number | null,
  theirs: number | null,
  extra: Partial<SportsGame> = {},
): SportsGame {
  return {
    id,
    providerGameId: id,
    league: "NFL",
    startAt,
    timeTbd: false,
    home: {
      teamId: followed.providerTeamId,
      name: followed.name,
      abbreviation: followed.providerTeamId,
      score: ours,
      logoUrl: null,
    },
    away: {
      teamId: "DEN",
      name: "Denver Broncos",
      abbreviation: "DEN",
      score: theirs,
      logoUrl: null,
    },
    venue: null,
    broadcasts: ["CBS"],
    state,
    detail: state === "FINAL" ? "Final" : state === "LIVE" ? "Q3" : null,
    followedTeamIds: [followed.id],
    color: null,
    memberIds: followed.memberIds,
    hideScores: followed.hideScores,
    clock: null,
    situation: [],
    finalAt: null,
    recordSeason: 2026,
    updatedAt: at(0),
    ...extra,
  };
}

describe("SportsView", () => {
  beforeEach(() => {
    seedFamilyStore({ name: "F", members: MEMBERS });
    useSportsStore.setState({ revealedGameIds: [] });
    seedMockSports({
      followed: [CHIEFS, BEARS],
      games: [
        game("kc-1", CHIEFS, at(-14 * DAY), "FINAL", 27, 20),
        game("kc-2", CHIEFS, at(-7 * DAY), "FINAL", 10, 17),
        game("kc-3", CHIEFS, at(3 * DAY), "SCHEDULED", null, null),
        game("kc-4", CHIEFS, at(10 * DAY), "SCHEDULED", null, null),
        game("chi-1", BEARS, at(-7 * DAY), "FINAL", 24, 3),
        game("chi-live", BEARS, at(-1 * HOUR), "LIVE", 14, 7),
      ],
    });
  });

  it("shows a card per followed team with its next game and recent results", async () => {
    renderWithUser(<SportsView />);

    const chiefs = await screen.findByRole("article", {
      name: "Kansas City Chiefs",
    });
    await within(chiefs).findByRole("list", { name: "Recent results" });
    expect(within(chiefs).getByText(/next/i)).toBeInTheDocument();
    expect(
      within(chiefs).getAllByText(/vs Denver Broncos/).length,
    ).toBeGreaterThan(0);
    const results = within(chiefs).getByRole("list", {
      name: "Recent results",
    });
    const rows = within(results).getAllByRole("listitem");
    // Newest first.
    expect(rows[0]).toHaveTextContent("L");
    expect(rows[0]).toHaveTextContent("10–17");
    expect(rows[1]).toHaveTextContent("W");
    expect(rows[1]).toHaveTextContent("27–20");
  });

  it("shows a live game, and keeps a hidden-score team's scores hidden", async () => {
    renderWithUser(<SportsView />);

    const bears = await screen.findByRole("article", { name: "Chicago Bears" });
    await within(bears).findByText("Q3");
    expect(within(bears).getByText(/live/i)).toBeInTheDocument();
    expect(within(bears).getByText("Q3")).toBeInTheDocument();
    // The Bears hide their scores: neither the live score nor the result (nor
    // whether they won) shows.
    expect(within(bears).queryByLabelText("Live score")).toBeNull();
    expect(bears).not.toHaveTextContent("24–3");
    const results = within(bears).getByRole("list", { name: "Recent results" });
    expect(within(results).queryByText("W")).toBeNull();
    expect(within(bears).getAllByText(/score hidden/i).length).toBeGreaterThan(
      0,
    );
  });

  it("shows each team's season record on its card and in its own view", async () => {
    const { user } = renderWithUser(<SportsView />);
    const chiefs = await screen.findByRole("article", {
      name: "Kansas City Chiefs",
    });
    expect(
      await within(chiefs).findByText("1–1 · 2026 season"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Open Kansas City Chiefs" }),
    );
    expect(await screen.findByText("1–1 · 2026 season")).toBeInTheDocument();
  });

  it("keeps the record off a hidden-score team until its results are revealed", async () => {
    // A record that changed overnight gives the result away.
    renderWithUser(<SportsView />);
    const bears = await screen.findByRole("article", { name: "Chicago Bears" });
    await within(bears).findByRole("list", { name: "Recent results" });
    expect(within(bears).queryByText("Record:")).toBeNull();

    act(() => useSportsStore.setState({ revealedGameIds: ["chi-1"] }));
    expect(
      await within(bears).findByText("1–0 · 2026 season"),
    ).toBeInTheDocument();
  });

  it("shows no record before the season's first game", async () => {
    seedMockSports({
      followed: [CHIEFS],
      games: [game("kc-3", CHIEFS, at(3 * DAY), "SCHEDULED", null, null)],
    });
    renderWithUser(<SportsView />);
    const chiefs = await screen.findByRole("article", {
      name: "Kansas City Chiefs",
    });
    await within(chiefs).findByText(/vs Denver Broncos/);
    expect(within(chiefs).queryByText("Record:")).toBeNull();
  });

  it("filters the teams to one member's", async () => {
    const { user } = renderWithUser(<SportsView />);
    await screen.findByRole("article", { name: "Kansas City Chiefs" });

    await user.click(screen.getByRole("button", { name: "Dad" }));
    expect(
      screen.queryByRole("article", { name: "Kansas City Chiefs" }),
    ).toBeNull();
    expect(
      screen.getByRole("article", { name: "Chicago Bears" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Everyone" }));
    expect(
      screen.getByRole("article", { name: "Kansas City Chiefs" }),
    ).toBeInTheDocument();
  });

  it("opens a team's whole schedule and its results, and goes back", async () => {
    const { user } = renderWithUser(<SportsView />);
    await user.click(
      await screen.findByRole("button", { name: "Open Kansas City Chiefs" }),
    );

    const schedule = await screen.findByRole("list", { name: "Schedule" });
    expect(within(schedule).getAllByRole("listitem")).toHaveLength(2);
    const results = screen.getByRole("list", { name: "Results" });
    expect(within(results).getAllByRole("listitem")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: /back/i }));
    expect(
      await screen.findByRole("article", { name: "Chicago Bears" }),
    ).toBeInTheDocument();
  });

  it("shows a live game's details in its team's view (the old chip's panel)", async () => {
    server.use(
      http.get(`${API_BASE}/sports/games/:id/summary`, () =>
        HttpResponse.json({
          data: {
            gameId: "chi-live",
            detail: "Q3",
            lines: [],
            situation: ["3rd & 4"],
            leaders: [
              { label: "Passing", name: "Pat Thrower", line: "14/20, 180 yds" },
            ],
          },
          message: "",
        }),
      ),
    );
    // Seen once revealed, as the Bears hide their scores.
    useSportsStore.setState({ revealedGameIds: ["chi-live"] });
    const { user } = renderWithUser(<SportsView />);
    await user.click(
      await screen.findByRole("button", { name: "Open Chicago Bears" }),
    );
    expect(await screen.findByText("Pat Thrower")).toBeInTheDocument();
    expect(screen.getByText("3rd & 4")).toBeInTheDocument();
  });

  it("manages the teams here, behind the parent lock", async () => {
    const { user } = renderWithUser(<SportsView />);
    await user.click(
      await screen.findByRole("button", { name: /manage teams/i }),
    );

    const dialog = await screen.findByRole("dialog", { name: "Manage teams" });
    // No parent has a PIN in this family, so the lock lets them straight in.
    expect(
      await within(dialog).findByRole("button", { name: "Follow a team" }),
    ).toBeInTheDocument();
  });

  it("says so when the family follows no teams yet", async () => {
    seedMockSports({ followed: [], games: [] });
    renderWithUser(<SportsView />);
    expect(
      await screen.findByText(/not following any teams yet/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /manage teams/i }),
    ).toBeInTheDocument();
  });
});
