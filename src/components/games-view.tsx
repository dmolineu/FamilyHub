import { useQuery } from "@tanstack/react-query";
import { Gamepad2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  ApiException,
  useActiveGameSessions,
  useChorePoints,
  useFamilyMembers,
  useGameScores,
  useGameSettings,
  useRewardShop,
  useStartGameSession,
} from "@/api";
import { MemberAvatar } from "@/components/calendar/components/member-avatar";
import { ParentPinPad } from "@/components/chores/parent-pin-pad";
import { Button } from "@/components/ui/button";
import {
  consoleArtUrl,
  listConsoleGames,
  playConsoleGame,
} from "@/lib/games-agent";
import type { GameBestScore, GameSession, GameSettings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import { useDisplayStore } from "@/stores/display-store";
import { useThemeStore } from "@/stores/theme-store";
import { HUB_GAMES, type HubGame } from "./games/catalog";
import { ConsolePlayer } from "./games/console-player";
import { GamePlayer } from "./games/game-player";
import {
  costOf,
  lengthsFor,
  MAX_PLAY_MINUTES,
  PARENT_LENGTHS,
} from "./games/play-time";

/** Where the parents' other-length picker starts, and its step. */
const OTHER_START = 45;
const OTHER_STEP = 5;

/** When a session ends, as a time; never, for a parent's session with no limit. */
function endOf(session: GameSession): number {
  return session.endsAt
    ? new Date(session.endsAt).getTime()
    : Number.POSITIVE_INFINITY;
}
/**
 * A session missing from the server's list with more than this left was stopped (on
 * another screen). Less than this, it is the end of the time, seen through a slightly
 * different clock, and the game says "Time's up!" as usual.
 */
const STOPPED_ELSEWHERE_MS = 30_000;

/**
 * The server's code for a no that a parent's PIN can lift: chores first, the daily cap
 * or the allowed hours (user, 2026-12-10). Points never are.
 */
const KID_LIMIT = "KID_LIMIT";

/** The PIN pad's go button for a length, or for a parent's game with no limit. */
function startLabel(minutes: number): string {
  return `Start ${minutes} minutes`;
}

type Step =
  | { kind: "who" }
  | { kind: "length"; memberId: string }
  // `anyway`: a parent is letting a kid play past a kids' limit.
  | {
      kind: "pin";
      memberId: string;
      minutes: number;
      anyway?: boolean;
    }
  // The session just bought rides along, for a game picked before the running list
  // has caught up with it.
  | { kind: "pick"; memberId: string; session?: GameSession }
  // The session is kept with the step: the server stops listing it once it is over,
  // and the game must still be able to say "Time's up!" and close.
  // `since` is when play began on this screen: only a running list fetched after it
  // can say the session was stopped.
  | {
      kind: "play";
      memberId: string;
      gameId: string;
      session: GameSession;
      since: number;
    }
  | {
      kind: "console";
      memberId: string;
      title: string;
      session: GameSession;
      since: number;
    };

/**
 * The lengths on offer, as minutes: each point choice that buys whole blocks and stays
 * within the family's most points a session (2, 5, 10 and 15 points are 4, 10, 20 and
 * 30 minutes at 1 point per 2 minutes). With none fitting, one to four blocks.
 */
/** The limits that apply to kids, in a line, so nobody is surprised by a no. */
function limitsNote(settings: GameSettings): string | null {
  const notes: string[] = [];
  if (
    settings.allowedHoursEnabled &&
    settings.allowedFrom &&
    settings.allowedUntil
  ) {
    notes.push(`games ${settings.allowedFrom}–${settings.allowedUntil}`);
  }
  if (settings.dailyCapEnabled && settings.dailyCapMinutes) {
    notes.push(`up to ${settings.dailyCapMinutes} minutes a day`);
  }
  if (settings.choresFirst) notes.push("chores first");
  if (settings.pinToStart) notes.push("a parent says yes");
  return notes.length > 0 ? `For kids: ${notes.join(", ")}.` : null;
}

/**
 * Games: pick who is playing and how long, spend the points, then play any of the
 * hub's games until the time runs out. Prices and kids' limits come from the
 * family's game settings; the server has the last word on every rule.
 */
export function GamesView() {
  const members = useFamilyMembers();
  const settingsQuery = useGameSettings();
  const activeQuery = useActiveGameSessions();
  const active = activeQuery.data ?? [];
  const points = useChorePoints().data ?? [];
  const waiting = useRewardShop().data?.waiting ?? [];
  const scores = useGameScores().data ?? [];
  const startSession = useStartGameSession();
  const [step, setStep] = useState<Step>({ kind: "who" });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // The kid's choice a kids' limit just refused, for "Play anyway".
  const [blocked, setBlocked] = useState<{
    memberId: string;
    minutes: number;
  } | null>(null);
  const [otherMinutes, setOtherMinutes] = useState(OTHER_START);
  // Whose profile this screen shows (their face tapped in the header), and whether
  // "Someone else" asked for the whole list anyway this time.
  const personId = useThemeStore((s) => s.person?.memberId ?? null);
  const [listOpen, setListOpen] = useState(false);
  // Console games are only on the wall, where the games helper runs beside the kiosk.
  const isWall = useDisplayStore((s) => s.mode === "wall");
  // Asked for as soon as the page opens: their folder can take seconds to reconnect.
  const consoleGames = useQuery({
    queryKey: ["games", "console"],
    queryFn: listConsoleGames,
    enabled: isWall,
    staleTime: 60 * 1000,
    retry: false, // "Try again" does it; a retry would add up to 20 more silent seconds.
  });
  const consoleSystems = consoleGames.data ?? [];

  const backToStart = useCallback(() => {
    setStep({ kind: "who" });
    setError(null);
    setBlocked(null);
  }, []);
  // Another kid at the wall while someone's profile shows: the whole list, this once.
  const someoneElse = useCallback(() => {
    setListOpen(true);
    backToStart();
  }, [backToStart]);

  // A different face tapped (or the family button) while choosing a length: start
  // over from that person, or from the whole list. Paying, playing and picking a
  // game are never interrupted.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs only when the person shown changes
  useEffect(() => {
    setListOpen(false);
    setStep((current) =>
      current.kind === "length" ? { kind: "who" } : current,
    );
  }, [personId]);

  // Stopped on another screen: the session left the server's list with time still on
  // it. Back to the start, saying so, instead of a game nobody is paying for.
  const playing =
    step.kind === "play" || step.kind === "console" ? step.session : null;
  const playingSince =
    step.kind === "play" || step.kind === "console" ? step.since : 0;
  const listed = activeQuery.data;
  const listedAt = activeQuery.dataUpdatedAt;
  useEffect(() => {
    if (!playing || !listed || listedAt <= playingSince) return;
    if (listed.some((s) => s.id === playing.id)) return;
    if (endOf(playing) - Date.now() <= STOPPED_ELSEWHERE_MS) return;
    setStep({ kind: "who" });
    setNotice(`${playing.memberName}'s game time was stopped.`);
  }, [playing, listed, listedAt, playingSince]);
  const consoleMemberId = step.kind === "console" ? step.memberId : null;
  const backToPicker = useCallback(() => {
    if (consoleMemberId) setStep({ kind: "pick", memberId: consoleMemberId });
  }, [consoleMemberId]);

  const settings = settingsQuery.data;
  if (!settings) {
    return (
      <p className="p-6 text-muted-foreground">
        {settingsQuery.isError ? "Games could not load." : "Loading…"}
      </p>
    );
  }
  if (!settings.enabled) {
    return (
      <p className="p-6 text-lg text-muted-foreground">
        Games are switched off. A parent can turn them on in Settings.
      </p>
    );
  }

  const sessionOf = (memberId: string): GameSession | undefined =>
    active.find((s) => s.memberId === memberId && endOf(s) > Date.now());
  const freePoints = (memberId: string) =>
    (points.find((p) => p.memberId === memberId)?.points ?? 0) -
    waiting
      .filter((r) => r.memberId === memberId)
      .reduce((sum, r) => sum + r.points, 0);
  const isKid = (memberId: string) =>
    members.find((m) => m.id === memberId)?.role === "KID";
  const memberName = (memberId: string) =>
    members.find((m) => m.id === memberId)?.name ?? "Someone";

  // A parent's own game always needs that parent's PIN: parents play free, so a kid
  // must not get free time by tapping a parent's name (user, 2026-12-09). Kids need
  // a parent's OK only when the family turns "A parent's PIN to start" on.
  const needsPin = (memberId: string) =>
    isKid(memberId) ? settings?.pinToStart === true : true;
  const startOrAsk = (memberId: string, minutes: number) =>
    needsPin(memberId)
      ? setStep({ kind: "pin", memberId, minutes })
      : buy(memberId, minutes);

  const buy = async (
    memberId: string,
    minutes: number,
    approver?: { id: string; pin: string },
    anyway = false,
  ) => {
    setError(null);
    setBlocked(null);
    try {
      const bought = await startSession.mutateAsync({
        memberId,
        minutes,
        ...(approver
          ? { approverMemberId: approver.id, pin: approver.pin }
          : {}),
        ...(anyway ? { parentOverride: true } : {}),
      });
      setStep({ kind: "pick", memberId, session: bought.data });
    } catch (e) {
      const message =
        e instanceof Error ? e.message : "That didn't go through.";
      // A kids' limit said no: say why, and offer a parent's PIN to play anyway.
      if (!anyway && e instanceof ApiException && e.reason === KID_LIMIT) {
        setError(message);
        setBlocked({ memberId, minutes });
        setStep({ kind: "length", memberId });
        return;
      }
      if (approver) throw e;
      setError(message);
      if (e instanceof ApiException && e.status === 403)
        setStep({ kind: "pin", memberId, minutes });
    }
  };

  const choose = (memberId: string) => {
    setError(null);
    setNotice(null);
    setBlocked(null);
    setStep(
      sessionOf(memberId)
        ? { kind: "pick", memberId }
        : { kind: "length", memberId },
    );
  };

  if (step.kind === "play") {
    const game = HUB_GAMES.find((g) => g.id === step.gameId);
    if (game) {
      return (
        <GamePlayer
          session={step.session}
          game={game}
          onChangeGame={() =>
            setStep({ kind: "pick", memberId: step.memberId })
          }
          onDone={backToStart}
          onTimeUp={() => {
            // User, 2026-12-14: when the time is over, back to the main hub page.
            backToStart();
            useAppStore.getState().setActiveModule(null);
          }}
          onExtended={(more) =>
            setStep((current) =>
              current.kind === "play"
                ? { ...current, session: more, since: Date.now() }
                : current,
            )
          }
        />
      );
    }
  }

  if (step.kind === "console") {
    return (
      <ConsolePlayer
        session={step.session}
        title={step.title}
        onClosed={backToPicker}
        onStopped={backToStart}
      />
    );
  }

  const startConsole = async (
    memberId: string,
    game: { id: string; title: string },
    bought?: GameSession,
  ) => {
    const session = sessionOf(memberId) ?? bought;
    if (!session) return;
    setError(null);
    try {
      await playConsoleGame(session.id, game.id);
      setStep({
        kind: "console",
        memberId,
        title: game.title,
        session,
        since: Date.now(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "The game didn't start.");
    }
  };

  // With someone's profile showing, the hub knows who is playing: their own time
  // and points, or their games when they still have time, instead of "Who is
  // playing?" (user, 2026-12-11). Someone no longer in the family gets the list.
  const shownId =
    !listOpen && personId && members.some((m) => m.id === personId)
      ? personId
      : null;
  const view: Step =
    step.kind === "who" && shownId
      ? sessionOf(shownId)
        ? { kind: "pick", memberId: shownId }
        : { kind: "length", memberId: shownId }
      : step;

  const kidsFirst = [
    ...members.filter((m) => m.role === "KID"),
    ...members.filter((m) => m.role !== "KID"),
  ];

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5 overflow-y-auto p-4 sm:p-6">
      <h2 className="flex items-center gap-2 text-2xl font-semibold text-foreground">
        <Gamepad2 className="h-6 w-6" aria-hidden="true" />
        Games
      </h2>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {blocked && view.kind === "length" && (
        <Button
          variant="outline"
          className="min-h-11"
          onClick={() => {
            setError(null);
            setBlocked(null);
            setStep({ kind: "pin", ...blocked, anyway: true });
          }}
        >
          Play anyway with a parent's PIN
        </Button>
      )}
      {notice && (
        <p role="status" className="text-base text-muted-foreground">
          {notice}
        </p>
      )}

      {view.kind === "who" && (
        <fieldset className="space-y-3">
          <legend className="mb-3 text-lg font-semibold text-foreground">
            Who is playing?
          </legend>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {kidsFirst.map((member) => {
              const running = sessionOf(member.id);
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => choose(member.id)}
                  className="flex min-h-28 flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-3 font-medium hover:bg-muted active:scale-[0.97]"
                >
                  <MemberAvatar
                    name={member.name}
                    color={member.color}
                    avatarUrl={member.avatarUrl}
                    hat={member.hat}
                    className="h-12 w-12 text-lg"
                  />
                  {member.name}
                  <span className="text-xs text-muted-foreground">
                    {running
                      ? "Playing now"
                      : `${freePoints(member.id)} points`}
                  </span>
                </button>
              );
            })}
          </div>
          {limitsNote(settings) && (
            <p className="text-sm text-muted-foreground">
              {limitsNote(settings)}
            </p>
          )}
        </fieldset>
      )}

      {view.kind === "who" && <HighScores scores={scores} />}

      {view.kind === "length" && (
        <div className="space-y-4">
          <Button variant="ghost" className="min-h-11" onClick={someoneElse}>
            ← Someone else
          </Button>
          <p className="text-lg font-semibold text-foreground">
            {memberName(view.memberId)} has {freePoints(view.memberId)} points
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(isKid(view.memberId) ? lengthsFor(settings) : PARENT_LENGTHS).map(
              (minutes) => {
                // Parents play free (user, 2026-11-29).
                const cost = isKid(view.memberId)
                  ? costOf(minutes, settings)
                  : 0;
                const price = cost === 0 ? "free" : `${cost} points`;
                return (
                  <Button
                    key={minutes}
                    className="min-h-20 flex-col text-lg"
                    aria-label={`${minutes} minutes, ${price}`}
                    disabled={
                      cost > freePoints(view.memberId) || startSession.isPending
                    }
                    onClick={() => startOrAsk(view.memberId, minutes)}
                  >
                    <span>{minutes} minutes</span>
                    <span className="text-sm font-normal opacity-80">
                      {price}
                    </span>
                  </Button>
                );
              },
            )}
          </div>
          {!isKid(view.memberId) && (
            <>
              {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would need a form */}
              <div
                role="group"
                aria-label="Other length"
                className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-border p-3"
              >
                <Button
                  variant="outline"
                  size="icon-lg"
                  className="min-h-12 min-w-12 text-2xl"
                  aria-label={`${OTHER_STEP} fewer minutes`}
                  disabled={otherMinutes <= OTHER_STEP}
                  onClick={() =>
                    setOtherMinutes((m) => Math.max(OTHER_STEP, m - OTHER_STEP))
                  }
                >
                  −
                </Button>
                <span className="min-w-32 text-center text-xl font-semibold tabular-nums text-foreground">
                  {otherMinutes} minutes
                </span>
                <Button
                  variant="outline"
                  size="icon-lg"
                  className="min-h-12 min-w-12 text-2xl"
                  aria-label={`${OTHER_STEP} more minutes`}
                  disabled={otherMinutes >= MAX_PLAY_MINUTES}
                  onClick={() =>
                    setOtherMinutes((m) =>
                      Math.min(MAX_PLAY_MINUTES, m + OTHER_STEP),
                    )
                  }
                >
                  +
                </Button>
                <Button
                  className="min-h-12 text-base"
                  aria-label={`Play ${otherMinutes} minutes, free`}
                  disabled={startSession.isPending}
                  onClick={() => startOrAsk(view.memberId, otherMinutes)}
                >
                  Play {otherMinutes} minutes
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {view.kind === "pin" && (
        <div className="space-y-4">
          <Button
            variant="ghost"
            className="min-h-11"
            onClick={() => setStep({ kind: "length", memberId: view.memberId })}
          >
            ← Back
          </Button>
          {view.anyway ? (
            // Asked every time: a parent's unlock a minute ago (for chores, say)
            // must not let a kid skip the limits on their own.
            <ParentPinPad
              prompt="A parent's OK to play anyway"
              submitLabel={startLabel(view.minutes)}
              askEveryTime
              onSubmit={(approverId, pin) =>
                buy(view.memberId, view.minutes, { id: approverId, pin }, true)
              }
            />
          ) : isKid(view.memberId) ? (
            <ParentPinPad
              prompt="A parent's OK to play"
              submitLabel={startLabel(view.minutes)}
              onSubmit={(approverId, pin) =>
                buy(view.memberId, view.minutes, { id: approverId, pin })
              }
            />
          ) : (
            <ParentPinPad
              prompt={`${memberName(view.memberId)}'s PIN to play`}
              submitLabel={startLabel(view.minutes)}
              memberId={view.memberId}
              askEveryTime
              onSubmit={(approverId, pin) =>
                buy(view.memberId, view.minutes, { id: approverId, pin })
              }
            />
          )}
        </div>
      )}

      {view.kind === "pick" && (
        <div className="space-y-4">
          <Button variant="ghost" className="min-h-11" onClick={someoneElse}>
            ← Someone else
          </Button>
          <PickHeading
            session={sessionOf(view.memberId)}
            name={memberName(view.memberId)}
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {HUB_GAMES.map((game: HubGame) => (
              <button
                key={game.id}
                type="button"
                onClick={() => {
                  const session =
                    sessionOf(view.memberId) ??
                    active.find((s) => s.memberId === view.memberId) ??
                    view.session;
                  // The time ran out while the list was open: buy more first.
                  setStep(
                    session
                      ? {
                          kind: "play",
                          memberId: view.memberId,
                          gameId: game.id,
                          session,
                          since: Date.now(),
                        }
                      : { kind: "length", memberId: view.memberId },
                  );
                }}
                className={cn(
                  "flex min-h-24 items-center gap-4 rounded-xl border border-border bg-card p-4 text-left hover:bg-muted active:scale-[0.98]",
                )}
              >
                <span className="text-5xl" aria-hidden="true">
                  {game.emoji}
                </span>
                <span>
                  <span className="block text-lg font-semibold text-foreground">
                    {game.name}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {game.blurb}
                  </span>
                  <ScoreToBeat
                    scores={rankedFor(scores, game.id)}
                    memberId={view.memberId}
                  />
                </span>
              </button>
            ))}
          </div>
          {isWall && consoleSystems.length === 0 && consoleGames.isFetching && (
            <p role="status" className="text-sm text-muted-foreground">
              Getting the console games…
            </p>
          )}
          {isWall &&
            consoleSystems.length === 0 &&
            consoleGames.isError &&
            !consoleGames.isFetching && (
              <div className="flex flex-wrap items-center gap-3">
                <p role="alert" className="text-sm text-muted-foreground">
                  The console games didn't load.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  onClick={() => consoleGames.refetch()}
                >
                  Try again
                </Button>
              </div>
            )}
          {consoleSystems.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                Console games (with a controller)
              </h3>
              {consoleSystems.map((system) => (
                <div key={system.id} className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    {system.name}
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                    {system.games.map((game) => (
                      <ConsoleGameTile
                        key={game.id}
                        game={game}
                        onPick={() =>
                          startConsole(view.memberId, game, view.session)
                        }
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A console game in the picker: its box art from the wall's games helper, with the
 * title under it. A game with no cover shows its title alone (user, 2026-12-10).
 */
function ConsoleGameTile({
  game,
  onPick,
}: {
  game: { id: string; title: string };
  onPick: () => void;
}) {
  const [noCover, setNoCover] = useState(false);
  return (
    <button
      type="button"
      onClick={onPick}
      className="flex min-h-14 flex-col items-center justify-end gap-2 rounded-lg border bg-card p-2 text-center text-sm font-medium text-foreground shadow-sm transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {!noCover && (
        <img
          src={consoleArtUrl(game.id)}
          alt=""
          loading="lazy"
          className="aspect-[3/4] w-full rounded object-contain"
          onError={() => setNoCover(true)}
        />
      )}
      <span>{game.title}</span>
    </button>
  );
}

/** One game's best scores, highest first (the earlier of a tie first, as the server sends). */
function rankedFor(scores: GameBestScore[], gameId: string): GameBestScore[] {
  return scores
    .filter((s) => s.game === gameId)
    .sort((a, b) => b.score - a.score);
}

/** On a game's card: the family's top score, and the player's own best under it. */
function ScoreToBeat({
  scores,
  memberId,
}: {
  scores: GameBestScore[];
  memberId: string;
}) {
  const top = scores[0];
  if (!top) return null;
  const mine = scores.find((s) => s.memberId === memberId);
  const text =
    top.memberId === memberId
      ? `Top: you, ${top.score}`
      : `Top: ${top.memberName} ${top.score}${mine ? ` · Yours: ${mine.score}` : ""}`;
  return <span className="block text-sm font-medium text-primary">{text}</span>;
}

/** How many names each game shows on the board. */
const BOARD_PLACES = 3;

/**
 * The family leaderboard on the first screen, so anyone walking past sees who to beat
 * without buying time. Only games someone has scored in.
 */
function HighScores({ scores }: { scores: GameBestScore[] }) {
  const boards = HUB_GAMES.filter((game) => game.scored)
    .map((game) => ({
      game,
      top: rankedFor(scores, game.id).slice(0, BOARD_PLACES),
    }))
    .filter((board) => board.top.length > 0);
  if (boards.length === 0) return null;
  return (
    <section
      aria-labelledby="games-high-scores"
      className="space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <h3
        id="games-high-scores"
        className="text-lg font-semibold text-foreground"
      >
        High scores
      </h3>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {boards.map(({ game, top }) => (
          <div key={game.id}>
            <p className="font-medium text-foreground">
              <span aria-hidden="true">{game.emoji}</span> {game.name}
            </p>
            <ol aria-label={game.name} className="mt-1 space-y-0.5">
              {top.map((entry) => (
                <li
                  key={entry.memberId}
                  className="flex justify-between gap-3 text-muted-foreground"
                >
                  <span>{entry.memberName}</span>{" "}
                  <span className="font-semibold tabular-nums text-foreground">
                    {entry.score}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

function PickHeading({
  session,
  name,
}: {
  session?: GameSession;
  name: string;
}) {
  const minutes = session?.endsAt
    ? Math.max(
        0,
        Math.ceil((new Date(session.endsAt).getTime() - Date.now()) / 60_000),
      )
    : 0;
  return (
    <p className="text-lg font-semibold text-foreground">
      {session
        ? session.endsAt
          ? `${name} has ${minutes} minutes left. Pick a game.`
          : `${name} is playing with no time limit. Pick a game.`
        : "Pick a game."}
    </p>
  );
}
