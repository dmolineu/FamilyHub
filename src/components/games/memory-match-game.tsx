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
  const columns = faces.length > 4 ? "grid-cols-4" : "grid-cols-2";

  return (
    <div className="mx-auto flex h-full w-full max-w-3xl flex-col items-center gap-4 p-4">
      <p className="text-lg font-semibold text-foreground">
        Turns: {game.turns}
      </p>
      <div className={cn("grid w-full gap-3", columns)}>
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
                "flex aspect-square items-center justify-center rounded-2xl text-5xl shadow-md transition-transform active:scale-95",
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
        <div role="status" className="flex flex-col items-center gap-3">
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
  );
}
