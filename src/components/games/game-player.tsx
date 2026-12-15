import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEndGameSession, useGameSettings, useSubmitGameScore } from "@/api";
import { LazyModule } from "@/components/shared/lazy-module";
import { Button } from "@/components/ui/button";
import type { GameScoreResult, GameSession } from "@/lib/types";
import { useGameSoundStore } from "@/stores/game-sound-store";
import { AddTimePanel } from "./add-time-panel";
import type { HubGame } from "./catalog";
import { fpsMeterOn } from "./engine/frame-stats";
import { GamePausedContext } from "./engine/use-game-loop";
import { FrameMeter } from "./frame-meter";

/** Warn this long before the end. */
const WARN_MS = 2 * 60 * 1000;
/** How long "Time's up!" shows before going back, when adding time is off. */
const TIMES_UP_MS = 4000;
/**
 * How long "Time's up! Add time?" waits before the game ends anyway. The score of the
 * round in play is still taken for 2 minutes after the end, so it waits no longer.
 */
const ADD_TIME_WAIT_MS = 2 * 60 * 1000;
/** How long "New best!" (or "Score not saved") stays up. */
const CHEER_MS = 4000;

/** What to say about a saved score; nothing when it didn't beat the player's best. */
function cheerFor(result: GameScoreResult): string | null {
  if (result.familyRecord) return `Family record! ${result.score}`;
  if (result.newBest) return `New best! ${result.score}`;
  return null;
}

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

interface GamePlayerProps {
  session: GameSession;
  game: HubGame;
  /** Back to the game picker; the session keeps running. */
  onChangeGame: () => void;
  /** Stopped early; back to the start. */
  onDone: () => void;
  /** The time ran out and no more was added; back to Home (user, 2026-12-14). */
  onTimeUp: () => void;
  /** Time was added: the game goes on with this session. */
  onExtended: (session: GameSession) => void;
  /** How long the add-time offer waits; tests shorten it. */
  addTimeWaitMs?: number;
}

/**
 * The game, full screen, under the session's countdown. The end time is the server's,
 * so a reload or another screen shows the same clock. A dialog, so the wall's
 * return-to-Home timer leaves a game alone. When the time runs out the game pauses
 * under "Time's up! Add time?", unless a parent switched adding time off; then it ends.
 */
export function GamePlayer({
  session,
  game,
  onChangeGame,
  onDone,
  onTimeUp,
  onExtended,
  addTimeWaitMs = ADD_TIME_WAIT_MS,
}: GamePlayerProps) {
  const end = useEndGameSession();
  const settings = useGameSettings().data;
  // Older servers don't say: on, like the server's default.
  const canAddTime = settings ? settings.addTimeEnabled !== false : false;
  // A parent's session with no time limit has no end: the clock counts up instead.
  const endsAt = session.endsAt
    ? new Date(session.endsAt).getTime()
    : Number.POSITIVE_INFINITY;
  const noLimit = !session.endsAt;
  const [now, setNow] = useState(() => Date.now());
  const [confirmStop, setConfirmStop] = useState(false);
  const submitScore = useSubmitGameScore();
  const [cheer, setCheer] = useState<string | null>(null);
  const muted = useGameSoundStore((s) => s.muted);
  const toggleSound = useGameSoundStore((s) => s.toggle);
  const left = endsAt - now;
  const timesUp = left <= 0;
  const offerTime = timesUp && canAddTime;

  // The game covers the whole screen, but the browser still drew the app under it on
  // every frame: the header's blur and Home's endless animations held the wall's Pi at
  // 30 fps (frame meter, 2026-12-11). index.css hides #root while this class is on.
  useEffect(() => {
    document.documentElement.classList.add("game-open");
    return () => document.documentElement.classList.remove("game-open");
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Time added: read the clock again at once, so the countdown starts at the new end.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the end time moves
  useEffect(() => {
    setNow(Date.now());
  }, [session.endsAt]);

  useEffect(() => {
    if (!cheer) return;
    const timer = window.setTimeout(() => setCheer(null), CHEER_MS);
    return () => window.clearTimeout(timer);
  }, [cheer]);

  // Time's up: back to Home after a moment, or once the add-time offer has waited.
  useEffect(() => {
    if (!timesUp) return;
    const timer = window.setTimeout(
      onTimeUp,
      canAddTime ? addTimeWaitMs : TIMES_UP_MS,
    );
    return () => window.clearTimeout(timer);
  }, [timesUp, onTimeUp, canAddTime, addTimeWaitMs]);

  const Game = game.component;
  // Saved under this session's player; a failed save never stops the game.
  const onScore = game.scored
    ? (score: number) =>
        submitScore.mutate(
          { sessionId: session.id, game: game.id, score },
          {
            onSuccess: (result) => setCheer(cheerFor(result)),
            onError: () => setCheer("Score not saved"),
          },
        )
    : undefined;
  const title = `${session.memberName} is playing ${game.name}`;

  // Portalled to <body> so no part of the app (header, side nav, a transition's stacking
  // context) can sit over the game; a solid base under the theme's tint, because theme
  // packs make the page background see-through on purpose.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[180] bg-white dark:bg-black"
    >
      {fpsMeterOn(window.location.search) && <FrameMeter />}
      <div className="flex h-full flex-col bg-background">
        <header className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-4 py-2 sm:gap-4 sm:px-6 sm:pt-5 sm:pb-3">
          <h2 className="min-w-0 flex-1 truncate text-3xl font-bold text-foreground">
            {game.emoji} {title}
          </h2>
          <p
            role="timer"
            aria-label={noLimit ? "Time played" : "Time left"}
            className={
              left <= WARN_MS
                ? "rounded-2xl bg-amber-500 px-5 py-1 text-5xl font-bold tabular-nums text-white"
                : "rounded-2xl bg-muted px-5 py-1 text-5xl font-bold tabular-nums text-foreground"
            }
          >
            {noLimit
              ? clock(now - new Date(session.startedAt).getTime())
              : clock(left)}
          </p>
          {game.hasSound && (
            <Button
              variant="outline"
              size="icon-lg"
              className="min-h-12 min-w-12"
              aria-label={muted ? "Turn sound on" : "Mute sound"}
              aria-pressed={muted}
              onClick={toggleSound}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </Button>
          )}
          <Button
            variant="outline"
            className="min-h-12 text-base"
            onClick={onChangeGame}
            disabled={timesUp}
          >
            Change game
          </Button>
          {confirmStop ? (
            <>
              <Button
                variant="destructive"
                className="min-h-12 text-base"
                disabled={end.isPending}
                onClick={() =>
                  end.mutate(
                    { id: session.id, memberId: session.memberId },
                    { onSuccess: onDone },
                  )
                }
              >
                Stop now
              </Button>
              <Button
                variant="ghost"
                className="min-h-12 text-base"
                onClick={() => setConfirmStop(false)}
              >
                Keep playing
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              className="min-h-12 text-base"
              onClick={() => setConfirmStop(true)}
              disabled={timesUp}
            >
              Stop playing
            </Button>
          )}
        </header>
        {left > 0 && left <= WARN_MS && (
          <p className="shrink-0 bg-amber-100 px-3 py-2 text-center text-lg font-medium text-amber-900">
            Two minutes left. The time you stop early isn't given back.
          </p>
        )}
        {end.isError && (
          <p
            role="alert"
            className="shrink-0 bg-destructive px-3 py-2 text-center text-xl font-bold text-white"
          >
            Couldn't stop. Try again?
          </p>
        )}
        {cheer && (
          <p
            role="status"
            className="shrink-0 bg-primary px-3 py-2 text-center text-2xl font-bold text-primary-foreground"
          >
            {cheer}
          </p>
        )}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {timesUp && !offerTime ? (
            <div
              role="status"
              className="flex h-full flex-col items-center justify-center gap-2"
            >
              <p className="text-4xl font-bold text-foreground">Time's up!</p>
              <p className="text-muted-foreground">
                Back to the hub in a moment.
              </p>
            </div>
          ) : (
            // Each game is its own download, fetched the first time it is picked. It
            // stays in the same place when time runs out, so the round isn't lost: it
            // stands still under the offer and goes on if time is added.
            <GamePausedContext.Provider value={timesUp}>
              <LazyModule label="games">
                <Game onScore={onScore} playerMemberId={session.memberId} />
              </LazyModule>
            </GamePausedContext.Provider>
          )}
          {timesUp && offerTime && settings && (
            <AddTimePanel
              session={session}
              settings={settings}
              onExtended={onExtended}
              onDone={onTimeUp}
            />
          )}
        </main>
      </div>
    </div>,
    document.body,
  );
}
