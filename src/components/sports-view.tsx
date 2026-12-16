import { ArrowLeft, Settings2 } from "lucide-react";
import { useState } from "react";
import {
  useFamilyData,
  useFamilyMembers,
  useFollowedTeams,
  useTeamGames,
} from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { ParentLock } from "@/components/settings/parent-lock";
import { TeamsSection } from "@/components/settings/teams-section";
import { LiveGameDetails } from "@/components/sports/live-game-details";
import { Button } from "@/components/ui/button";
import { ResponsiveFormDialog } from "@/components/ui/responsive-form-dialog";
import { scoreVisible } from "@/lib/sports-events";
import {
  liveGame,
  nextGame,
  opponentLine,
  recentResults,
  recordGames,
  remainingGames,
  seasonLabel,
  seasonRecord,
  teamOutcome,
  teamScoreLine,
  teamsForMember,
} from "@/lib/sports-view-model";
import type { FollowedTeam, SportsGame } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useSportsStore } from "@/stores/sports-store";

const RECENT_RESULTS = 5;

/** "Sun, Dec 14, 12:00 PM" in the family's zone, or the date and "time TBA". */
function when(game: SportsGame, timeZone: string | undefined): string {
  const date = new Date(game.startAt);
  if (game.timeTbd) {
    const day = new Intl.DateTimeFormat("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone,
    }).format(date);
    return `${day}, time TBA`;
  }
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(date);
}

/** Whether this device may show a game's score ("Hide scores" teams need a tap). */
function useScoreShown(): (game: SportsGame) => boolean {
  const revealed = useSportsStore((state) => state.revealedGameIds);
  return (game) => scoreVisible(game, new Set(revealed));
}

function TeamLogo({ team, size }: { team: FollowedTeam; size: string }) {
  if (!team.logoUrl) return null;
  return (
    <img
      src={team.logoUrl}
      alt=""
      draggable={false}
      className={cn("shrink-0 object-contain", size)}
    />
  );
}

/** "Score hidden": tapping reveals it on this device, as on the calendar. */
function HiddenScore({ game }: { game: SportsGame }) {
  const reveal = useSportsStore((state) => state.reveal);
  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        reveal(game.id);
      }}
      className="min-h-11 text-sm text-muted-foreground underline-offset-2 hover:underline"
    >
      Score hidden
    </button>
  );
}

/**
 * "Record: 8–6 · 2026 season". Left out before the first game, and while any result in
 * it is still hidden on this device: a record that changed overnight gives a score away.
 */
function TeamRecord({
  games,
  team,
}: {
  games: SportsGame[];
  team: FollowedTeam;
}) {
  const scoreShown = useScoreShown();
  const record = seasonRecord(games, team.providerTeamId);
  if (!record || !recordGames(games).every(scoreShown)) return null;
  return (
    <p className="text-sm">
      <span className="font-semibold">Record:</span>{" "}
      <span className="tabular-nums">
        {`${record.text} · ${seasonLabel(team.league, record.season)} season`}
      </span>
    </p>
  );
}

function LiveBlock({ game, team }: { game: SportsGame; team: FollowedTeam }) {
  const shown = useScoreShown()(game);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-red-500/10 px-3 py-2">
      <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-red-600 dark:text-red-400">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-red-500" />
        Live
      </span>
      {shown ? (
        <output
          aria-label="Live score"
          className="text-lg font-semibold tabular-nums"
        >
          {teamScoreLine(game, team.providerTeamId)}
        </output>
      ) : (
        <HiddenScore game={game} />
      )}
      <span className="text-sm text-muted-foreground">
        {opponentLine(game, team.providerTeamId)}
      </span>
      {game.detail && (
        <span className="text-sm font-medium">{game.detail}</span>
      )}
      {game.clock && (
        <span className="text-sm tabular-nums text-muted-foreground">
          {game.clock}
        </span>
      )}
    </div>
  );
}

function ResultRow({ game, team }: { game: SportsGame; team: FollowedTeam }) {
  const shown = useScoreShown()(game);
  const outcome = teamOutcome(game, team.providerTeamId);
  return (
    <li className="flex items-center gap-3 text-sm">
      {shown && outcome ? (
        <span
          className={cn(
            "w-6 shrink-0 text-center font-bold",
            outcome === "W"
              ? "text-emerald-600 dark:text-emerald-400"
              : outcome === "L"
                ? "text-red-600 dark:text-red-400"
                : "text-muted-foreground",
          )}
        >
          {outcome}
        </span>
      ) : (
        <span aria-hidden="true" className="w-6 shrink-0" />
      )}
      {shown ? (
        <span className="w-16 shrink-0 tabular-nums font-medium">
          {teamScoreLine(game, team.providerTeamId)}
        </span>
      ) : (
        <HiddenScore game={game} />
      )}
      <span className="min-w-0 truncate text-muted-foreground">
        {opponentLine(game, team.providerTeamId)}
        {game.detail && game.detail !== "Final" ? ` · ${game.detail}` : ""}
      </span>
    </li>
  );
}

function ScheduleRow({
  game,
  team,
  timeZone,
}: {
  game: SportsGame;
  team: FollowedTeam;
  timeZone: string | undefined;
}) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-3 text-sm">
      <span className="w-44 shrink-0 font-medium">{when(game, timeZone)}</span>
      <span>{opponentLine(game, team.providerTeamId)}</span>
      {game.broadcasts.length > 0 && (
        <span className="text-muted-foreground">
          {game.broadcasts.join(", ")}
        </span>
      )}
    </li>
  );
}

function Fans({ team }: { team: FollowedTeam }) {
  const members = useFamilyMembers();
  const fans = members.filter((member) => team.memberIds.includes(member.id));
  if (fans.length === 0) return null;
  return (
    <span className="flex -space-x-1.5">
      <span className="sr-only">
        Fans: {fans.map((f) => f.name).join(", ")}
      </span>
      {fans.map((fan) => (
        <MemberAvatar
          key={fan.id}
          name={fan.name}
          color={fan.color}
          avatarUrl={fan.avatarUrl}
          size="sm"
        />
      ))}
    </span>
  );
}

/** One followed team: what is on now, what is next and how the last games went. */
function TeamCard({
  team,
  onOpen,
}: {
  team: FollowedTeam;
  onOpen: () => void;
}) {
  const timeZone = useFamilyData()?.timezone;
  const games = useTeamGames(team.id).data ?? [];
  const now = new Date();
  const live = liveGame(games);
  const next = nextGame(games, now);
  const results = recentResults(games, RECENT_RESULTS);

  return (
    <article
      aria-label={team.name}
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4"
      style={team.color ? { borderLeft: `4px solid ${team.color}` } : undefined}
    >
      <button
        type="button"
        aria-label={`Open ${team.name}`}
        onClick={onOpen}
        className="-m-1 flex min-h-11 items-center gap-3 rounded-lg p-1 text-left hover:bg-muted"
      >
        <TeamLogo team={team} size="h-10 w-10" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold">
            {team.name}
          </span>
          <span className="block text-xs text-muted-foreground">
            {team.league.replaceAll("_", " ")}
          </span>
        </span>
        <Fans team={team} />
      </button>

      {live && <LiveBlock game={live} team={team} />}

      <TeamRecord games={games} team={team} />

      <div className="text-sm">
        <span className="font-semibold">Next: </span>
        {next ? (
          <span>
            {opponentLine(next, team.providerTeamId)} ·{" "}
            <span className="text-muted-foreground">
              {when(next, timeZone)}
              {next.broadcasts.length > 0 ? ` · ${next.broadcasts[0]}` : ""}
            </span>
          </span>
        ) : (
          <span className="text-muted-foreground">No games scheduled</span>
        )}
      </div>

      {results.length > 0 && (
        <ul aria-label="Recent results" className="space-y-1">
          {results.map((game) => (
            <ResultRow key={game.id} game={game} team={team} />
          ))}
        </ul>
      )}
    </article>
  );
}

/** One team's whole remaining schedule and this season's results. */
function TeamDetail({
  team,
  onBack,
}: {
  team: FollowedTeam;
  onBack: () => void;
}) {
  const timeZone = useFamilyData()?.timezone;
  const games = useTeamGames(team.id).data ?? [];
  const scoreShown = useScoreShown();
  const live = liveGame(games);
  const upcoming = remainingGames(games, new Date());
  const results = recentResults(games, games.length);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="ghost"
          className="h-11 gap-2"
          onClick={onBack}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to all teams
        </Button>
      </div>
      <div className="flex items-center gap-3">
        <TeamLogo team={team} size="h-14 w-14" />
        <h2 className="text-2xl font-semibold">{team.name}</h2>
        <Fans team={team} />
      </div>
      <TeamRecord games={games} team={team} />
      {live && <LiveBlock game={live} team={team} />}
      {live && scoreShown(live) && <LiveGameDetails game={live} />}
      <section className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Schedule
        </h3>
        {upcoming.length === 0 ? (
          <p className="text-sm text-muted-foreground">No games scheduled.</p>
        ) : (
          <ul aria-label="Schedule" className="space-y-2">
            {upcoming.map((game) => (
              <ScheduleRow
                key={game.id}
                game={game}
                team={team}
                timeZone={timeZone}
              />
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-2">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Results
        </h3>
        {results.length === 0 ? (
          <p className="text-sm text-muted-foreground">No games played yet.</p>
        ) : (
          <ul aria-label="Results" className="space-y-1">
            {results.map((game) => (
              <ResultRow key={game.id} game={game} team={team} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

/**
 * The Sports page (user, 2026-12-13): a card per followed team with its live game,
 * next game and recent results, a filter by fan, each team's whole schedule, and the
 * team settings that used to be in Settings, behind the same parent lock.
 */
export function SportsView() {
  const teamsQuery = useFollowedTeams();
  const members = useFamilyMembers();
  const [memberId, setMemberId] = useState<string | null>(null);
  const [openTeamId, setOpenTeamId] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const teams = teamsQuery.data ?? [];
  const fans = members.filter((member) =>
    teams.some((team) => team.memberIds.includes(member.id)),
  );
  const shown = teamsForMember(teams, memberId);
  const openTeam = teams.find((team) => team.id === openTeamId) ?? null;

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-4">
        {openTeam ? (
          <TeamDetail team={openTeam} onBack={() => setOpenTeamId(null)} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-2">
              {fans.length > 0 && (
                <fieldset className="m-0 flex min-w-0 flex-wrap gap-2 border-0 p-0">
                  <legend className="sr-only">Show teams for</legend>
                  {[{ id: null, name: "Everyone" }, ...fans].map((person) => (
                    <Button
                      key={person.id ?? "everyone"}
                      type="button"
                      size="sm"
                      variant={memberId === person.id ? "default" : "outline"}
                      aria-pressed={memberId === person.id}
                      className="h-11 rounded-full px-4"
                      onClick={() => setMemberId(person.id)}
                    >
                      {person.name}
                    </Button>
                  ))}
                </fieldset>
              )}
              <Button
                type="button"
                variant="outline"
                className="ml-auto h-11 gap-2"
                onClick={() => setManaging(true)}
              >
                <Settings2 className="h-4 w-4" aria-hidden="true" />
                Manage teams
              </Button>
            </div>

            {teamsQuery.isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : teams.length === 0 ? (
              <p className="text-muted-foreground">
                The family is not following any teams yet. Tap Manage teams to
                follow one.
              </p>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {shown.map((team) => (
                  <TeamCard
                    key={team.id}
                    team={team}
                    onOpen={() => setOpenTeamId(team.id)}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <ResponsiveFormDialog
        open={managing}
        onOpenChange={setManaging}
        title="Manage teams"
        initialHeight="full"
        dialogClassName="max-w-lg"
        titleClassName="text-xl"
      >
        <ParentLock
          isOpen={managing}
          prompt="Who is changing the teams?"
          onLock={() => setManaging(false)}
        >
          <TeamsSection />
        </ParentLock>
      </ResponsiveFormDialog>
    </div>
  );
}
