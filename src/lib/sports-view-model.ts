import type { FollowedTeam, SportsGame } from "@/lib/types";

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
