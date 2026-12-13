import { describe, expect, it } from "vitest";
import type { SportsGame } from "@/lib/types";
import {
  FINAL_LINGER_MS,
  isStale,
  minutesSinceUpdate,
  overlayGames,
} from "./sports-overlay";

const NOW = new Date("2027-01-10T20:00:00Z");
const MIN = 60 * 1000;

function game(
  id: string,
  state: SportsGame["state"],
  startAt: string,
  extra: Partial<SportsGame> = {},
): SportsGame {
  return {
    id,
    providerGameId: id,
    league: "NBA",
    startAt,
    timeTbd: false,
    home: {
      teamId: "5",
      name: "Chicago Bulls",
      abbreviation: "CHI",
      score: 1,
      logoUrl: null,
    },
    away: {
      teamId: "10",
      name: "Golden State Warriors",
      abbreviation: "GSW",
      score: 2,
      logoUrl: null,
    },
    venue: null,
    broadcasts: [],
    state,
    detail: null,
    followedTeamIds: ["f"],
    color: null,
    memberIds: [],
    hideScores: false,
    clock: null,
    situation: [],
    finalAt: null,
    updatedAt: NOW.toISOString(),
    ...extra,
  };
}

describe("sports overlay", () => {
  it("keeps the 30-minute linger the server uses", () => {
    expect(FINAL_LINGER_MS).toBe(30 * MIN);
  });

  it("shows live games and recent finals, newest start on top, never games not yet started", () => {
    const games = [
      game("early", "LIVE", "2027-01-10T17:00:00Z"),
      game("soon", "SCHEDULED", "2027-01-10T20:10:00Z"),
      game("late", "LIVE", "2027-01-10T19:00:00Z"),
      game("just-ended", "FINAL", "2027-01-10T16:00:00Z", {
        finalAt: new Date(NOW.getTime() - 10 * MIN).toISOString(),
      }),
    ];
    expect(overlayGames(games, NOW, []).map((g) => g.id)).toEqual([
      "late",
      "early",
      "just-ended",
    ]);
  });

  it("drops a final game 30 minutes after it ended, even between refreshes", () => {
    const old = game("old", "FINAL", "2027-01-10T16:00:00Z", {
      finalAt: new Date(NOW.getTime() - 31 * MIN).toISOString(),
    });
    const unknown = game("unknown", "FINAL", "2027-01-10T16:00:00Z");
    expect(overlayGames([old, unknown], NOW, [])).toEqual([]);
  });

  it("leaves out games closed on this device", () => {
    const games = [
      game("a", "LIVE", "2027-01-10T19:00:00Z"),
      game("b", "LIVE", "2027-01-10T18:00:00Z"),
    ];
    expect(overlayGames(games, NOW, ["a"]).map((g) => g.id)).toEqual(["b"]);
  });

  it("calls data older than two minutes stale and says how old", () => {
    const fresh = game("f", "LIVE", "2027-01-10T19:00:00Z", {
      updatedAt: new Date(NOW.getTime() - 90 * 1000).toISOString(),
    });
    const stale = game("s", "LIVE", "2027-01-10T19:00:00Z", {
      updatedAt: new Date(NOW.getTime() - 4 * MIN - 5000).toISOString(),
    });
    expect(isStale(fresh, NOW)).toBe(false);
    expect(isStale(stale, NOW)).toBe(true);
    expect(minutesSinceUpdate(stale, NOW)).toBe(4);
  });
});
