import { describe, expect, it } from "vitest";
import type { FollowedTeam, SportsGame } from "@/lib/types";
import {
  liveGame,
  nextGame,
  opponentLine,
  recentResults,
  remainingGames,
  seasonLabel,
  seasonRecord,
  teamOutcome,
  teamsForMember,
} from "./sports-view-model";

const BULLS = "5";

function game(
  id: string,
  startAt: string,
  state: SportsGame["state"],
  bullsHome: boolean,
  bulls: number | null = null,
  other: number | null = null,
): SportsGame {
  const bullsSide = {
    teamId: BULLS,
    name: "Chicago Bulls",
    abbreviation: "CHI",
    score: bulls,
    logoUrl: null,
  };
  const otherSide = {
    teamId: "10",
    name: "Golden State Warriors",
    abbreviation: "GSW",
    score: other,
    logoUrl: null,
  };
  return {
    id,
    providerGameId: id,
    league: "NBA",
    startAt,
    timeTbd: false,
    home: bullsHome ? bullsSide : otherSide,
    away: bullsHome ? otherSide : bullsSide,
    venue: null,
    broadcasts: [],
    state,
    detail: state === "FINAL" ? "Final" : null,
    followedTeamIds: ["followed-5"],
    color: null,
    memberIds: [],
    hideScores: false,
    clock: null,
    situation: [],
    finalAt: null,
    updatedAt: startAt,
  };
}

const NOW = new Date("2027-01-10T12:00:00Z");
const GAMES = [
  game("g1", "2027-01-01T01:00:00Z", "FINAL", true, 100, 90),
  game("g2", "2027-01-03T01:00:00Z", "FINAL", false, 99, 101),
  game("g3", "2027-01-05T01:00:00Z", "POSTPONED", true),
  game("g4", "2027-01-07T01:00:00Z", "FINAL", true, 88, 88),
  game("g5", "2027-01-10T11:00:00Z", "LIVE", false, 50, 48),
  game("g6", "2027-01-12T01:00:00Z", "SCHEDULED", true),
  game("g7", "2027-01-14T01:00:00Z", "SCHEDULED", false),
];

describe("sports view model", () => {
  it("finds the next game that has not started", () => {
    expect(nextGame(GAMES, NOW)?.id).toBe("g6");
    expect(nextGame(GAMES.slice(0, 5), NOW)).toBeNull();
  });

  it("finds the game on now", () => {
    expect(liveGame(GAMES)?.id).toBe("g5");
    expect(liveGame(GAMES.slice(0, 4))).toBeNull();
  });

  it("lists played games newest first, at most as many as asked", () => {
    expect(recentResults(GAMES, 2).map((g) => g.id)).toEqual(["g4", "g2"]);
    expect(recentResults(GAMES, 5).map((g) => g.id)).toEqual([
      "g4",
      "g2",
      "g1",
    ]);
  });

  it("lists the games still to come, soonest first", () => {
    expect(remainingGames(GAMES, NOW).map((g) => g.id)).toEqual(["g6", "g7"]);
  });

  it("says how a final game went for the team", () => {
    expect(teamOutcome(GAMES[0], BULLS)).toBe("W");
    expect(teamOutcome(GAMES[1], BULLS)).toBe("L");
    expect(teamOutcome(GAMES[3], BULLS)).toBe("T");
    expect(teamOutcome(GAMES[5], BULLS)).toBeNull();
  });

  describe("season record", () => {
    const counted = (g: SportsGame, recordSeason: number | null) => ({
      ...g,
      recordSeason,
    });

    it("counts wins and losses, home and away, and ties only when there are any", () => {
      const played = GAMES.map((g) => counted(g, 2026));
      expect(seasonRecord(played.slice(0, 3), BULLS)).toEqual({
        season: 2026,
        text: "1–1",
      });
      // A tie counts; the live game and the ones to come do not.
      expect(seasonRecord(played, BULLS)?.text).toBe("1–1–1");
    });

    it("leaves out games that count toward no season, like playoffs", () => {
      expect(
        seasonRecord([counted(GAMES[0], 2026), counted(GAMES[1], null)], BULLS)
          ?.text,
      ).toBe("1–0");
    });

    it("counts only the latest season played", () => {
      const games = [
        counted(GAMES[0], 2025),
        counted(GAMES[1], 2026),
        counted(GAMES[5], 2027),
      ];
      expect(seasonRecord(games, BULLS)).toEqual({ season: 2026, text: "0–1" });
    });

    it("is null before any counted game, or from a server that does not say", () => {
      expect(seasonRecord([], BULLS)).toBeNull();
      expect(seasonRecord(GAMES, BULLS)).toBeNull();
    });
  });

  it("names a season by its year, or both years where it crosses New Year", () => {
    expect(seasonLabel("MLB", 2026)).toBe("2026");
    expect(seasonLabel("NFL", 2026)).toBe("2026");
    expect(seasonLabel("NBA", 2026)).toBe("2026–27");
    expect(seasonLabel("MENS_COLLEGE_BASKETBALL", 2099)).toBe("2099–00");
  });

  it("names the opponent from the team's side", () => {
    expect(opponentLine(GAMES[0], BULLS)).toBe("vs Golden State Warriors");
    expect(opponentLine(GAMES[1], BULLS)).toBe("at Golden State Warriors");
  });

  it("filters teams to one member's, or all of them", () => {
    const teams = [
      { id: "a", memberIds: ["zakai"] },
      { id: "b", memberIds: ["dad", "zakai"] },
      { id: "c", memberIds: [] },
    ] as unknown as FollowedTeam[];
    expect(teamsForMember(teams, null).map((t) => t.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(teamsForMember(teams, "dad").map((t) => t.id)).toEqual(["b"]);
  });
});
