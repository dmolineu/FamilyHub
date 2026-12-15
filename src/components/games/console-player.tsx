import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useEndGameSession } from "@/api";
import { Button } from "@/components/ui/button";
import { agentStatus, stopConsoleGame } from "@/lib/games-agent";
import type { GameSession } from "@/lib/types";

/** How often to ask the helper whether the game is still running. */
const STATUS_EVERY_MS = 3000;

function clock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

interface ConsolePlayerProps {
  session: GameSession;
  title: string;
  /** The game closed (the player quit, or time ran out); the session may go on. */
  onClosed: () => void;
  /** Stopped for good: the session is over. */
  onStopped: () => void;
}

/**
 * What the wall shows under a console game: RetroArch covers it while it runs, so
 * this is what is left when the game closes, plus Stop for a parent with a phone.
 * Goes back to the picker as soon as the helper says the game has closed.
 */
export function ConsolePlayer({
  session,
  title,
  onClosed,
  onStopped,
}: ConsolePlayerProps) {
  const end = useEndGameSession();
  const [now, setNow] = useState(() => Date.now());
  const noLimit = !session.endsAt;
  const left = session.endsAt
    ? new Date(session.endsAt).getTime() - now
    : now - new Date(session.startedAt).getTime();

  useEffect(() => {
    const tick = window.setInterval(() => setNow(Date.now()), 1000);
    const poll = window.setInterval(async () => {
      try {
        const status = await agentStatus();
        if (!status.playing) onClosed();
      } catch {
        // The helper restarting: ask again next time.
      }
    }, STATUS_EVERY_MS);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(poll);
    };
  }, [onClosed]);

  const stop = async () => {
    await stopConsoleGame().catch(() => undefined);
    // As the session's own player, which the API asks for. A refused stop still
    // leaves this screen: the console game is already closed.
    end.mutate(
      { id: session.id, memberId: session.memberId },
      { onSuccess: onStopped, onError: onStopped },
    );
  };

  // Over the whole page and solid, like the touch games (see GamePlayer).
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${session.memberName} is playing ${title} on the screen`}
      className="fixed inset-0 z-[180] bg-white dark:bg-black"
    >
      <div className="flex h-full flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <p className="text-3xl font-bold text-foreground">🎮 {title}</p>
        <p
          role="timer"
          aria-label={noLimit ? "Time played" : "Time left"}
          className="text-6xl font-bold tabular-nums text-foreground"
        >
          {clock(left)}
        </p>
        <p className="max-w-md text-muted-foreground">
          Press Select and Start together on the controller to quit early, or
          hold the top-right corner of the screen for 3 seconds. The Home button
          (or holding Select) opens the game menu to save or load. The game
          closes by itself when the time is up.
        </p>
        <Button
          variant="destructive"
          className="min-h-11"
          disabled={end.isPending}
          onClick={stop}
        >
          Stop playing
        </Button>
      </div>
    </div>,
    document.body,
  );
}
