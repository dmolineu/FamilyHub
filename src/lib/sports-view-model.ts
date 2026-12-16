import type { FollowedTeam, SportsGame, SportsLeague } from "@/lib/types";

/** The team's game on now, if any. */
export function liveGame(games: SportsGame[]): SportsGame | null {
  return games.find((game) => game.state === "LIVE") ?? null;
}

/** Games not yet started, soonest first (the server sends them earliest first). */
export function remainingGames(games: SportsGame[], now: Date): SportsGame[] {
  return games.filter(
    (game) =>
      game.state === "SCHEDULED" && new Date(game.startAt) >= startOfDay(now),
  );
}

/** The next game that has not started; null when the schedule has none left. */
export function nextGame(games: SportsGame[], now: Date): SportsGame | null {
  return remainingGames(games, now)[0] ?? null;
}

/** Played games, newest first, at most `count`. */
export function recentResults(
  games: SportsGame[],
  count: number,
): SportsGame[] {
  return games
    .filter((game) => game.state === "FINAL")
    .sort((a, b) => b.startAt.localeCompare(a.startAt))
    .slice(0, count);
}

/** "W", "L" or "T" for a final game from one team's side; null before the end or without scores. */
export function teamOutcome(
  game: SportsGame,
  providerTeamId: string,
): "W" | "L" | "T" | null {
  if (game.state !== "FINAL") return null;
  const { ours, theirs } = scores(game, providerTeamId);
  if (ours === null || theirs === null) return null;
  if (ours === theirs) return "T";
  return ours > theirs ? "W" : "L";
}

/** Final games that count toward the record of the latest season the team has played in. */
export function recordGames(games: SportsGame[]): SportsGame[] {
  const counted = games.filter(
    (game) => game.state === "FINAL" && game.recordSeason != null,
  );
  const latest = Math.max(...counted.map((game) => game.recordSeason ?? 0));
  return counted.filter((game) => game.recordSeason === latest);
}

/**
 * A team's wins and losses ("8–6"), with ties only when it has any ("8–6–1"), and the
 * season they belong to. Between seasons that is the last one played. Null before the
 * first game, rather than "0–0".
 */
export function seasonRecord(
  games: SportsGame[],
  providerTeamId: string,
): { season: number; text: string } | null {
  const played = recordGames(games);
  const season = played[0]?.recordSeason;
  if (season == null) return null;
  const count = { W: 0, L: 0, T: 0 };
  for (const game of played) {
    const outcome = teamOutcome(game, providerTeamId);
    if (outcome) count[outcome] += 1;
  }
  const text = `${count.W}–${count.L}${count.T > 0 ? `–${count.T}` : ""}`;
  return { season, text };
}

/** "2026", or "2026–27" for basketball, whose seasons cross New Year midway. */
export function seasonLabel(league: SportsLeague, season: number): string {
  const crossesNewYear =
    league === "NBA" || league === "MENS_COLLEGE_BASKETBALL";
  if (!crossesNewYear) return String(season);
  return `${season}–${String((season + 1) % 100).padStart(2, "0")}`;
}

/** "27–20": the team's score first. */
export function teamScoreLine(
  game: SportsGame,
  providerTeamId: string,
): string {
  const { ours, theirs } = scores(game, providerTeamId);
  return `${ours ?? 0}–${theirs ?? 0}`;
}

/** "vs Denver Broncos" at home, "at Denver Broncos" away. */
export function opponentLine(game: SportsGame, providerTeamId: string): string {
  const home = game.home.teamId === providerTeamId;
  return home ? `vs ${game.away.name}` : `at ${game.home.name}`;
}

/** Every team, or only the ones a member is a fan of. */
export function teamsForMember(
  teams: FollowedTeam[],
  memberId: string | null,
): FollowedTeam[] {
  return memberId === null
    ? teams
    : teams.filter((team) => team.memberIds.includes(memberId));
}

function scores(game: SportsGame, providerTeamId: string) {
  const home = game.home.teamId === providerTeamId;
  return {
    ours: home ? game.home.score : game.away.score,
    theirs: home ? game.away.score : game.home.score,
  };
}

// A game later today still counts as upcoming even if its clock time has passed
// without it going live yet (sources run late); one the source never updated
// from an earlier day does not.
function startOfDay(now: Date): Date {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  return day;
}
