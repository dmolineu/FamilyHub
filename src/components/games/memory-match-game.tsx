import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HubGameProps } from "./catalog";
import { flip, isWon, newMemoryGame } from "./logic/memory-match";

const ANIMALS = ["🐶", "🐱", "🦊", "🐼", "🐸", "🦁", "🐵", "🐧"] as const;

/** Memory Match keeps no score for the board (fewer turns is better), so it ignores onScore. */
interface MemoryMatchGameProps extends HubGameProps {
  /** The pictures to pair up; eight animals unless a test says otherwise. */
  faces?: readonly string[];
  rng?: () => number;
}

/**
 * Memory Match: tap two cards to turn them over; a pair stays up. Big cards for small
 * fingers, and no time pressure, so the youngest can play.
 */
export function MemoryMatchGame({
  faces = ANIMALS,
  rng = Math.random,
}: MemoryMatchGameProps) {
  const [game, setGame] = useState(() => newMemoryGame(faces, rng));
  const won = isWon(game);
  const cols = faces.length > 4 ? 4 : 2;
  const rows = Math.max(1, Math.ceil(game.cards.length / cols));

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col items-center gap-2 p-3 sm:gap-3 sm:p-4">
      <p className="shrink-0 text-lg font-semibold text-foreground">
        Turns: {game.turns}
      </p>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div
          className="relative"
          style={{
            aspectRatio: `${cols} / ${rows}`,
            width: `min(100cqw, 48rem, calc(100cqh * ${cols} / ${rows}))`,
          }}
        >
          <div
            className="grid h-full w-full gap-2 sm:gap-3"
            style={{
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
            }}
          >
            {game.cards.map((card, index) => {
              const shown = card.faceUp || card.matched;
              const name = `Card ${index + 1}, ${shown ? card.face : "face down"}${card.matched ? ", found" : ""}`;
              return (
                <button
                  key={index}
                  type="button"
                  aria-label={name}
                  onClick={() => setGame((current) => flip(current, index))}
                  className={cn(
                    "flex h-full w-full min-h-0 min-w-0 items-center justify-center rounded-2xl text-[clamp(1.5rem,14cqmin,3rem)] shadow-md transition-transform active:scale-95",
                    shown ? "bg-card" : "bg-primary text-primary-foreground",
                    card.matched && "opacity-70 ring-4 ring-green-500/60",
                  )}
                >
                  {shown ? card.face : "?"}
                </button>
              );
            })}
          </div>
          {won && (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-2xl bg-background/85 p-4 text-center"
            >
              <p className="text-2xl font-bold text-foreground">
                You found them all in {game.turns} turns!
              </p>
              <Button
                className="min-h-11"
                onClick={() => setGame(newMemoryGame(faces, rng))}
              >
                Play again
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
