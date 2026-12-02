import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HubGameProps } from "./catalog";
import {
  COLS,
  drop,
  emptyGrid,
  type Grid,
  hubMove,
  isFull,
  type Player,
  winner,
} from "./logic/four-in-a-row";

type Mode = "hub" | "two";

const NAMES: Record<Player, string> = { 1: "Red", 2: "Yellow" };
/** A beat before the hub plays, so its move is seen landing. */
const HUB_DELAY_MS = 500;

/**
 * Four in a Row: drop discs; four in a line wins. Play the hub (it plays yellow) or a
 * second person on the same screen.
 */
export function FourInARowGame({
  rng = Math.random,
}: HubGameProps & { rng?: () => number }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const [grid, setGrid] = useState<Grid>(emptyGrid);
  const [turn, setTurn] = useState<Player>(1);
  const won = winner(grid);
  const draw = !won && isFull(grid);
  const hubThinking = mode === "hub" && turn === 2 && !won && !draw;

  useEffect(() => {
    if (!hubThinking) return;
    const timer = window.setTimeout(() => {
      setGrid(
        (current) => drop(current, hubMove(current, 2, rng), 2) ?? current,
      );
      setTurn(1);
    }, HUB_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [hubThinking, rng]);

  if (mode === null) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4 p-4">
        <p className="text-xl font-semibold text-foreground">Four in a Row</p>
        <Button
          className="min-h-14 w-56 text-lg"
          onClick={() => setMode("hub")}
        >
          Play the hub
        </Button>
        <Button
          variant="outline"
          className="min-h-14 w-56 text-lg"
          onClick={() => setMode("two")}
        >
          Two players
        </Button>
      </div>
    );
  }

  const play = (column: number) => {
    const next = drop(grid, column, turn);
    if (!next) return;
    setGrid(next);
    setTurn(turn === 1 ? 2 : 1);
  };

  const status = won
    ? mode === "hub"
      ? won === 1
        ? "You win!"
        : "The hub wins!"
      : `${NAMES[won]} wins!`
    : draw
      ? "It's a draw"
      : mode === "hub"
        ? hubThinking
          ? "The hub is thinking…"
          : "Your turn"
        : `${NAMES[turn]}'s turn`;

  const restart = () => {
    setGrid(emptyGrid());
    setTurn(1);
  };

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col items-center gap-2 p-3 sm:gap-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
        <p role="status" className="text-xl font-semibold text-foreground">
          {status}
        </p>
        {(won || draw) && (
          <div className="flex gap-2">
            <Button className="min-h-11" onClick={restart}>
              Play again
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => setMode(null)}
            >
              Change players
            </Button>
          </div>
        )}
      </div>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div className="flex w-[min(100cqw,42rem,calc((100cqh-3.5rem)*7/6))] flex-col gap-1.5">
          <div className="grid w-full shrink-0 grid-cols-7 gap-1">
            {Array.from({ length: COLS }, (_, c) => (
              <button
                key={c}
                type="button"
                aria-label={`Drop in column ${c + 1}`}
                disabled={
                  Boolean(won) || draw || hubThinking || grid[0][c] !== 0
                }
                onClick={() => play(c)}
                className="flex h-12 items-center justify-center rounded-lg bg-muted text-2xl font-bold disabled:opacity-40"
              >
                ↓
              </button>
            ))}
          </div>
          <div className="grid aspect-[7/6] w-full grid-cols-7 grid-rows-6 gap-1 rounded-2xl bg-blue-700 p-2">
            {grid.flatMap((row, r) =>
              row.map((cell, c) => (
                <span
                  key={`${r}-${c}`}
                  role="img"
                  aria-label={cell === 0 ? "Empty" : `${NAMES[cell]} disc`}
                  className={cn(
                    "h-full w-full min-h-0 min-w-0 rounded-full",
                    cell === 0
                      ? "bg-background"
                      : cell === 1
                        ? "bg-red-500"
                        : "bg-yellow-400",
                  )}
                />
              )),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
