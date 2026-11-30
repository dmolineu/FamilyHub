import { useEffect, useState } from "react";
import { useEndGameSession } from "@/api";
import { Button } from "@/components/ui/button";
import type { GameSession } from "@/lib/types";
import type { HubGame } from "./catalog";

/** Warn this long before the end. */
const WARN_MS = 2 * 60 * 1000;
/** How long "Time's up!" shows before going back. */
const TIMES_UP_MS = 4000;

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
  /** The session is over (time up, or stopped); back to the start. */
  onDone: () => void;
}

/**
 * The game, full screen, under the session's countdown. The end time is the server's,
 * so a reload or another screen shows the same clock. A dialog, so the wall's
 * return-to-Home timer leaves a game alone.
 */
export function GamePlayer({
  session,
  game,
  onChangeGame,
  onDone,
}: GamePlayerProps) {
  const end = useEndGameSession();
  const endsAt = new Date(session.endsAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  const [confirmStop, setConfirmStop] = useState(false);
  const left = endsAt - now;
  const timesUp = left <= 0;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!timesUp) return;
    const timer = window.setTimeout(onDone, TIMES_UP_MS);
    return () => window.clearTimeout(timer);
  }, [timesUp, onDone]);

  const Game = game.component;
  const title = `${session.memberName} is playing ${game.name}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[150] flex flex-col bg-background"
    >
      <header className="flex flex-wrap items-center gap-3 border-b border-border p-3">
        <p className="min-w-0 flex-1 truncate text-lg font-semibold text-foreground">
          {game.emoji} {title}
        </p>
        <p
          className={
            left <= WARN_MS
              ? "rounded-full bg-amber-500 px-3 py-1 text-lg font-bold tabular-nums text-white"
              : "rounded-full bg-muted px-3 py-1 text-lg font-bold tabular-nums text-foreground"
          }
        >
          {clock(left)}
        </p>
        <Button
          variant="outline"
          className="min-h-11"
          onClick={onChangeGame}
          disabled={timesUp}
        >
          Change game
        </Button>
        {confirmStop ? (
          <>
            <Button
              variant="destructive"
              className="min-h-11"
              disabled={end.isPending}
              onClick={() => end.mutate(session.id, { onSuccess: onDone })}
            >
              Stop now
            </Button>
            <Button
              variant="ghost"
              className="min-h-11"
              onClick={() => setConfirmStop(false)}
            >
              Keep playing
            </Button>
          </>
        ) : (
          <Button
            variant="ghost"
            className="min-h-11"
            onClick={() => setConfirmStop(true)}
            disabled={timesUp}
          >
            Stop playing
          </Button>
        )}
      </header>
      {left > 0 && left <= WARN_MS && (
        <p className="bg-amber-100 px-3 py-1 text-center text-sm font-medium text-amber-900">
          Two minutes left. The time you stop early isn't given back.
        </p>
      )}
      <main className="min-h-0 flex-1 overflow-auto">
        {timesUp ? (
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
          <Game />
        )}
      </main>
    </div>
  );
}
