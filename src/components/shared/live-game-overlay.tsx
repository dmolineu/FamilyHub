import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { useFamilyData, useLiveGames } from "@/api";
import { useIsMobile } from "@/hooks";
import { isNightTime } from "@/lib/night";
import { scoreVisible } from "@/lib/sports-events";
import {
  isStale,
  minutesSinceUpdate,
  overlayGames,
} from "@/lib/sports-overlay";
import type { GameSideInfo, SportsGame } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores";
import { useScreensaverStore } from "@/stores/screensaver-store";
import { useSportsStore } from "@/stores/sports-store";

/** About a third of the wall's height: more games fold into "+N more". */
const MAX_CARDS = 3;
/**
 * The cards re-read the time this often, so a "Final" card leaves and "updated N min
 * ago" moves on between refreshes. A re-render every 30 s, never a running animation:
 * the wall is a Raspberry Pi.
 */
const TICK_MS = 30 * 1000;

function useNow(everyMs: number): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}

function label(side: GameSideInfo): string {
  return side.abbreviation ?? side.name;
}

/** How a card is read out: "Live: Chicago Bulls 101, Golden State Warriors 99, Q4". */
function cardName(game: SportsGame, shown: boolean): string {
  const prefix = game.state === "FINAL" ? "Final" : "Live";
  const detail =
    game.detail && game.detail !== "Final" ? `, ${game.detail}` : "";
  return shown
    ? `${prefix}: ${game.away.name} ${game.away.score ?? 0}, ${game.home.name} ${game.home.score ?? 0}${detail}`
    : `${prefix}: ${game.away.name} at ${game.home.name}, score hidden${detail}`;
}

function SideRow({ side, shown }: { side: GameSideInfo; shown: boolean }) {
  return (
    <div className="flex items-center gap-2">
      {side.logoUrl ? (
        <img
          src={side.logoUrl}
          alt=""
          draggable={false}
          className="h-6 w-6 shrink-0 object-contain"
        />
      ) : (
        <span aria-hidden="true" className="h-6 w-6 shrink-0" />
      )}
      <span className="flex-1 truncate font-semibold">{label(side)}</span>
      {shown && (
        <span className="text-xl font-bold tabular-nums">
          {side.score ?? 0}
        </span>
      )}
    </div>
  );
}

function GameCard({ game, now }: { game: SportsGame; now: Date }) {
  const revealed = useSportsStore((state) => state.revealedGameIds);
  const dismiss = useSportsStore((state) => state.dismiss);
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const shown = scoreVisible(game, new Set(revealed));
  const final = game.state === "FINAL";
  const matchup = `${game.away.name} at ${game.home.name}`;

  return (
    <section
      aria-label={cardName(game, shown)}
      className="pointer-events-auto relative rounded-xl border border-border bg-card/85 text-card-foreground shadow-lg"
      style={game.color ? { borderLeft: `4px solid ${game.color}` } : undefined}
    >
      <button
        type="button"
        aria-label={`Open Sports for ${matchup}`}
        onClick={() => setActiveModule("sports")}
        className="block w-full space-y-1 rounded-xl p-3 pr-12 text-left"
      >
        <SideRow side={game.away} shown={shown} />
        <SideRow side={game.home} shown={shown} />
        <div className="flex flex-wrap items-center gap-x-2 pt-0.5 text-sm">
          {final ? (
            <span className="font-semibold">Final</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-bold uppercase text-red-600 dark:text-red-400">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-red-500"
              />
              Live
            </span>
          )}
          {game.detail && game.detail !== "Final" && (
            <span className="font-medium">{game.detail}</span>
          )}
          {game.clock && (
            <span className="tabular-nums text-muted-foreground">
              {game.clock}
            </span>
          )}
          {!shown && (
            <span className="text-muted-foreground">Score hidden</span>
          )}
        </div>
        {shown && game.situation.length > 0 && (
          <ul className="text-xs text-muted-foreground">
            {game.situation.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {isStale(game, now) && (
          <p className="text-xs text-muted-foreground">
            Updated {minutesSinceUpdate(game, now)} min ago
          </p>
        )}
      </button>
      <button
        type="button"
        aria-label={`Close ${matchup} for this game`}
        onClick={() => dismiss(game.id)}
        className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
}

/**
 * Small cards in the bottom-right corner while a followed team plays (user,
 * 2026-12-13): the score, the period and clock, and a sport's essentials, then
 * "Final" for 30 minutes. Each card's X hides that game on this device until it ends.
 * It sits under dialogs, PIN pads and games (they cover it), over the screensaver,
 * and not at all during the screensaver's night blackout. The card is 85% opaque
 * with no backdrop blur, which the Pi draws slowly.
 */
export function LiveGameOverlay() {
  const games = useLiveGames().data ?? [];
  const dismissed = useSportsStore((state) => state.dismissedGameIds);
  const setActiveModule = useAppStore((state) => state.setActiveModule);
  const screensaverOn = useScreensaverStore((state) => state.isActive);
  const night = useScreensaverStore((state) => state.night);
  const timeZone = useFamilyData()?.timezone;
  const now = useNow(TICK_MS);
  const isPhone = useIsMobile();

  const dark =
    screensaverOn &&
    night.enabled &&
    isNightTime(now, timeZone, night.from, night.to);
  const onNow = overlayGames(games, now, dismissed);
  if (dark || onNow.length === 0) return null;
  const shown = onNow.slice(0, MAX_CARDS);
  const more = onNow.length - shown.length;

  return (
    <aside
      aria-label="Live games"
      className={cn(
        "pointer-events-none fixed right-4 flex max-h-[34vh] w-72 max-w-[calc(100vw-2rem)] flex-col gap-2",
        screensaverOn ? "z-[205]" : "z-40",
      )}
      // On a phone the bottom nav (about 4.5rem plus the safe area) owns the
      // bottom edge; the cards sit just above it so they never cover More.
      style={{
        bottom: isPhone ? "calc(5.5rem + env(safe-area-inset-bottom))" : "1rem",
      }}
    >
      {shown.map((game) => (
        <GameCard key={game.id} game={game} now={now} />
      ))}
      {more > 0 && (
        <button
          type="button"
          onClick={() => setActiveModule("sports")}
          className="pointer-events-auto min-h-11 self-end rounded-full border border-border bg-card/85 px-4 text-sm font-semibold shadow"
        >
          +{more} more
        </button>
      )}
    </aside>
  );
}
