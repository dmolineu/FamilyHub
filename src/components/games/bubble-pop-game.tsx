import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { HubGameProps } from "./catalog";
import {
  BUBBLE_ROUND_MS,
  type BubbleState,
  newBubbleState,
  pop,
  tick,
} from "./logic/bubble-pop";
import { useReportScore } from "./use-report-score";

const FRAME_MS = 50;

/**
 * Bubble Pop: thirty seconds of bubbles floating up; tap to pop. Small bubbles score
 * more. Pops on touch-down, so quick fingers count.
 */
export function BubblePopGame({
  rng = Math.random,
  onScore,
}: HubGameProps & { rng?: () => number }) {
  const [state, setState] = useState<BubbleState | null>(null);
  const done = state !== null && state.elapsedMs >= BUBBLE_ROUND_MS;
  // The clock runs only while a round is on: it starts with Start and stops at the end.
  const running = state !== null && !done;
  useReportScore(onScore, state?.score ?? 0, state === null || done);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setState((current) => (current ? tick(current, FRAME_MS, rng) : current));
    }, FRAME_MS);
    return () => window.clearInterval(timer);
  }, [running, rng]);

  if (state === null) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4 p-4 text-center">
        <p className="text-xl font-semibold text-foreground">
          Pop as many bubbles as you can in 30 seconds!
        </p>
        <Button
          className="min-h-14 w-48 text-lg"
          onClick={() => setState(newBubbleState())}
        >
          Start
        </Button>
      </div>
    );
  }

  const secondsLeft = Math.max(
    0,
    Math.ceil((BUBBLE_ROUND_MS - state.elapsedMs) / 1000),
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 justify-between text-lg font-semibold text-foreground">
        <span>Score: {state.score}</span>
        <span>{secondsLeft}s</span>
      </div>
      <div className="relative min-h-0 flex-1 touch-none overflow-hidden rounded-2xl bg-sky-100 dark:bg-sky-950">
        {!done &&
          state.bubbles.map((bubble) => (
            <button
              key={bubble.id}
              type="button"
              aria-label="Bubble"
              onPointerDown={() =>
                setState((current) =>
                  current ? pop(current, bubble.id) : current,
                )
              }
              className="absolute aspect-square rounded-full border-2 border-white/80 shadow-inner"
              style={{
                left: `${bubble.x}%`,
                bottom: `${bubble.y}%`,
                width: `${bubble.size}%`,
                background: `radial-gradient(circle at 30% 30%, white, hsl(${bubble.hue} 80% 65% / 0.8))`,
              }}
            />
          ))}
        {done && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3"
          >
            <p className="text-3xl font-bold text-foreground">
              Time's up! Score {state.score}
            </p>
            <Button
              className="min-h-11"
              onClick={() => setState(newBubbleState())}
            >
              Again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
