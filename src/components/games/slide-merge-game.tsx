import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HubGameProps } from "./catalog";
import {
  type Board,
  canMove,
  type Direction,
  move,
  newSlideGame,
  spawn,
} from "./logic/slide-merge";
import { useReportScore } from "./use-report-score";

const TILE_COLOURS: Record<number, string> = {
  2: "bg-amber-100 text-amber-900",
  4: "bg-amber-200 text-amber-900",
  8: "bg-orange-300 text-white",
  16: "bg-orange-400 text-white",
  32: "bg-orange-500 text-white",
  64: "bg-red-500 text-white",
  128: "bg-yellow-400 text-white",
  256: "bg-yellow-500 text-white",
  512: "bg-lime-500 text-white",
  1024: "bg-emerald-500 text-white",
};

/** A swipe shorter than this (px) is a tap, not a move. */
const SWIPE_MIN = 30;

/**
 * Slide & Merge: swipe (or use the arrows) to slide every tile; equal tiles that meet
 * join up. Ends when no move is left.
 */
export function SlideMergeGame({
  rng = Math.random,
  onScore,
}: HubGameProps & { rng?: () => number }) {
  const [board, setBoard] = useState<Board>(() => newSlideGame(rng));
  const [score, setScore] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  const over = !canMove(board);
  useReportScore(onScore, score, over);

  const go = useCallback(
    (direction: Direction) => {
      setBoard((current) => {
        const result = move(current, direction);
        if (!result.moved) return current;
        setScore((s) => s + result.gained);
        return spawn(result.board, rng);
      });
    },
    [rng],
  );

  useEffect(() => {
    const keys: Record<string, Direction> = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowUp: "up",
      ArrowDown: "down",
    };
    const onKey = (event: KeyboardEvent) => {
      const direction = keys[event.key];
      if (direction) {
        event.preventDefault();
        go(direction);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);

  const restart = () => {
    setBoard(newSlideGame(rng));
    setScore(0);
  };

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col items-center gap-2 p-3 sm:gap-3 sm:p-4">
      <p className="shrink-0 text-lg font-semibold text-foreground">
        Score: {score}
      </p>
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div className="relative aspect-square h-[min(100cqw,100cqh,32rem)] w-[min(100cqw,100cqh,32rem)]">
          {/* biome-ignore lint/a11y/useSemanticElements: a swipe surface, not a form group */}
          <div
            role="group"
            aria-label="Slide & Merge board"
            className="grid h-full w-full touch-none grid-cols-4 grid-rows-4 gap-2 rounded-2xl bg-muted p-2"
            onPointerDown={(e) => {
              start.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const from = start.current;
              start.current = null;
              if (!from) return;
              const dx = e.clientX - from.x;
              const dy = e.clientY - from.y;
              if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
              if (Math.abs(dx) > Math.abs(dy)) go(dx > 0 ? "right" : "left");
              else go(dy > 0 ? "down" : "up");
            }}
          >
            {board.flatMap((row, r) =>
              row.map((value, c) => (
                <div
                  key={`${r}-${c}`}
                  data-testid="slide-tile"
                  className={cn(
                    "flex h-full w-full min-h-0 min-w-0 items-center justify-center rounded-xl text-[clamp(1rem,7cqmin,1.875rem)] font-bold",
                    value === 0
                      ? "bg-background/60"
                      : (TILE_COLOURS[value] ??
                          "bg-primary text-primary-foreground"),
                  )}
                >
                  {value === 0 ? "" : value}
                </div>
              )),
            )}
          </div>
          {over && (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-2xl bg-background/85 p-4 text-center"
            >
              <p className="text-xl font-bold text-foreground">
                No moves left. Score {score}.
              </p>
              <Button className="min-h-11" onClick={restart}>
                New game
              </Button>
            </div>
          )}
        </div>
      </div>
      <div className="grid shrink-0 grid-cols-3 gap-1.5 sm:gap-2">
        <span />
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Slide up"
          onClick={() => go("up")}
        >
          <ArrowUp />
        </Button>
        <span />
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Slide left"
          onClick={() => go("left")}
        >
          <ArrowLeft />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Slide down"
          onClick={() => go("down")}
        >
          <ArrowDown />
        </Button>
        <Button
          variant="outline"
          size="icon-lg"
          aria-label="Slide right"
          onClick={() => go("right")}
        >
          <ArrowRight />
        </Button>
      </div>
    </div>
  );
}
