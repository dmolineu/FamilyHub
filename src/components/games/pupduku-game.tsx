import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HubGameProps } from "./catalog";
import {
  clashes,
  cycleCell,
  emptyMarks,
  type Hint,
  isSolved,
  type Marks,
  newEasyPupdukuPuzzle,
  newPupdukuPuzzle,
  nextHint,
  type Puzzle,
  scoreFor,
  solutionMarks,
} from "./logic/pupduku";
import { CLASH_COLOUR, PATCH_COLOURS } from "./logic/pupduku-colours";
import { useReportScore } from "./use-report-score";

/**
 * The board sizes offered, smallest (for the kids) first. Each comes plain and easy:
 * an easy one goes one step at a time (user, 2026-12-10).
 */
const SIZES = [5, 6, 7, 8];

const THICK = "3px solid rgb(30 30 40 / 0.75)";
const THIN = "1px solid rgb(30 30 40 / 0.15)";
/** The ring around a hinted square. */
const HINT_RING = "inset 0 0 0 5px #1d4ed8";
/** What a hint costs on the clock, so the leaderboard stays fair. */
const HINT_SECONDS = 15;

/** What the hint says, beside the lit-up squares. */
function hintText(hint: Hint | null): string {
  if (!hint) return "No sure step right now: check your puppies.";
  switch (hint.kind) {
    case "wrong":
      return "That puppy can't be right.";
    case "colour":
      return "This colour has just one square left.";
    case "row":
      return `Row ${hint.index + 1} has just one square left.`;
    case "column":
      return `Column ${hint.index + 1} has just one square left.`;
    case "spot":
      return "Try putting a puppy in the highlighted square.";
  }
}

interface PupdukuGameProps extends HubGameProps {
  /** Makes the puzzle for a size, easy or not; a test hands in a fixed one. */
  makePuzzle?: (size: number, easy: boolean) => Puzzle;
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Pupdoku: put one puppy in every row, column and coloured patch, with no two puppies
 * touching, not even at a corner. Tap a square once for a cross (no puppy here), twice
 * for a puppy, three times to clear it. Each puzzle is new and has exactly one answer.
 * The score is higher on bigger boards and for faster solves; only a solve counts.
 */
export function PupdukuGame({
  onScore,
  makePuzzle = (size, easy) =>
    easy ? newEasyPupdukuPuzzle(size) : newPupdukuPuzzle(size),
}: PupdukuGameProps) {
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [easy, setEasy] = useState(false);
  const [marks, setMarks] = useState<Marks>([]);
  const [startedAt, setStartedAt] = useState(0);
  const [now, setNow] = useState(0);
  // The hint on show, until the next tap (undefined: none asked for).
  const [hint, setHint] = useState<Hint | null | undefined>(undefined);
  const [revealed, setRevealed] = useState(false);

  const solved = puzzle !== null && !revealed && isSolved(puzzle, marks);
  const seconds = (now - startedAt) / 1000;
  const [solvedIn, setSolvedIn] = useState<number | null>(null);
  const ended = solvedIn !== null || revealed;
  const score =
    solvedIn === null || !puzzle ? 0 : scoreFor(puzzle.size, solvedIn, easy);
  useReportScore(onScore, score, solvedIn !== null);

  // The clock ticks while a puzzle is on, and stops at the solve or reveal.
  useEffect(() => {
    if (!puzzle || solved || revealed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [puzzle, solved, revealed]);

  useEffect(() => {
    if (solved && !revealed && solvedIn === null)
      setSolvedIn((Date.now() - startedAt) / 1000);
  }, [solved, revealed, solvedIn, startedAt]);

  const clashing = useMemo(
    () => (puzzle ? clashes(puzzle, marks) : new Set<string>()),
    [puzzle, marks],
  );

  const start = (size: number, asEasy = easy) => {
    const next = makePuzzle(size, asEasy);
    setEasy(asEasy);
    const at = Date.now();
    setPuzzle(next);
    setMarks(emptyMarks(next.size));
    setStartedAt(at);
    setNow(at);
    setSolvedIn(null);
    setRevealed(false);
    setHint(undefined);
  };

  const restart = () => {
    if (!puzzle) return;
    setMarks(emptyMarks(puzzle.size));
    setHint(undefined);
  };

  const revealSolution = () => {
    if (!puzzle) return;
    setMarks(solutionMarks(puzzle));
    setRevealed(true);
    setHint(undefined);
    setNow(Date.now());
  };

  const showHint = () => {
    if (!puzzle) return;
    setHint(nextHint(puzzle, marks));
    setStartedAt((at) => at - HINT_SECONDS * 1000);
    setNow(Date.now());
  };
  const hinted = new Set((hint?.squares ?? []).map(([r, c]) => `${r},${c}`));

  if (!puzzle) {
    return (
      <div className="mx-auto flex h-full w-full max-w-md flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-4xl" aria-hidden="true">
          🐶
        </p>
        <p className="text-lg text-foreground">
          One puppy in every row, every column and every colour. Puppies can't
          touch, not even at the corners.
        </p>
        <div className="grid w-full grid-cols-2 gap-3">
          {SIZES.flatMap((size) => [
            <Button
              key={`${size}-easy`}
              variant="outline"
              className="min-h-14 text-lg"
              onClick={() => start(size, true)}
            >
              {`${size} × ${size} Easy`}
            </Button>,
            <Button
              key={size}
              className="min-h-14 text-lg"
              onClick={() => start(size, false)}
            >
              {`${size} × ${size}`}
            </Button>,
          ])}
        </div>
      </div>
    );
  }

  const { size, regions } = puzzle;
  const differs = (r: number, c: number, nr: number, nc: number) =>
    regions[nr]?.[nc] !== undefined && regions[nr][nc] !== regions[r][c];

  return (
    <div className="mx-auto flex h-full min-h-0 w-full flex-col items-center gap-2 p-3 sm:gap-3 sm:p-4">
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 sm:gap-3">
        <p className="text-lg font-semibold tabular-nums text-foreground">
          ⏱ {clock(solvedIn ?? seconds)}
        </p>
        {solvedIn === null && (
          <>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => start(size)}
            >
              New puzzle
            </Button>
            <Button
              variant="outline"
              className="min-h-11"
              onClick={() => setPuzzle(null)}
            >
              Size
            </Button>
            {!revealed && (
              <>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={showHint}
                >
                  Hint (+{HINT_SECONDS} s)
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={restart}
                >
                  Restart
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={revealSolution}
                >
                  Show solution
                </Button>
              </>
            )}
          </>
        )}
      </div>
      {revealed ? (
        <p
          role="status"
          className="shrink-0 text-center text-base font-semibold text-foreground"
        >
          🐶 Solution shown — puzzle ended (no score).
        </p>
      ) : (
        <p className="shrink-0 text-center text-sm text-muted-foreground">
          Tap once for ✕, twice for 🐶. One in every row, column and colour; no
          touching.
          {easy &&
            " Easy: at every step, some row, column or colour has just one square left."}
        </p>
      )}
      {hint !== undefined && (
        <p
          aria-live="polite"
          className="shrink-0 text-center text-base font-semibold text-foreground"
        >
          💡 {hintText(hint)}
        </p>
      )}
      <div className="flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
        <div className="relative aspect-square h-[min(100cqw,100cqh,40rem)] w-[min(100cqw,100cqh,40rem)]">
          {/* biome-ignore lint/a11y/useSemanticElements: a board of buttons, not a form group */}
          <div
            role="group"
            aria-label="Pupdoku board"
            className="grid h-full w-full overflow-hidden rounded-xl"
            style={{
              gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`,
              gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`,
              border: THICK,
            }}
          >
            {marks.flatMap((line, r) =>
              line.map((mark, c) => {
                const clash = clashing.has(`${r},${c}`);
                const lit = hinted.has(`${r},${c}`);
                const said =
                  mark === "pup"
                    ? "puppy"
                    : mark === "cross"
                      ? "cross"
                      : "empty";
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    disabled={ended}
                    aria-label={`Row ${r + 1}, column ${c + 1}, ${said}${clash ? ", clashes" : ""}${lit ? ", hint" : ""}`}
                    onClick={() => {
                      setHint(undefined);
                      setMarks((m) => cycleCell(m, r, c));
                    }}
                    className={cn(
                      "flex h-full w-full min-h-0 min-w-0 select-none items-center justify-center text-[clamp(1rem,calc(60cqmin/var(--pup-size)),3rem)] leading-none text-slate-700 transition-transform active:scale-95 disabled:cursor-default",
                      clash && "animate-pulse",
                    )}
                    style={
                      {
                        "--pup-size": size,
                        backgroundColor: clash
                          ? CLASH_COLOUR
                          : PATCH_COLOURS[regions[r][c] % PATCH_COLOURS.length],
                        boxShadow: lit ? HINT_RING : undefined,
                        borderTop:
                          r > 0 && differs(r, c, r - 1, c) ? THICK : THIN,
                        borderLeft:
                          c > 0 && differs(r, c, r, c - 1) ? THICK : THIN,
                      } as CSSProperties
                    }
                  >
                    {mark === "pup" ? "🐶" : mark === "cross" ? "✕" : ""}
                  </button>
                );
              }),
            )}
          </div>
          {solvedIn !== null && (
            <div
              role="status"
              className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-background/85 p-4 text-center"
            >
              <p className="text-2xl font-bold text-foreground">
                🐶 Solved in {clock(solvedIn)}! Score {score}.
              </p>
              <div className="flex gap-3">
                <Button className="min-h-11" onClick={() => start(size)}>
                  New puzzle
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => setPuzzle(null)}
                >
                  Other size
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
