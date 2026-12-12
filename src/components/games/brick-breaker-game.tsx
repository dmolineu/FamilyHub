import type { PointerEvent as ReactPointerEvent } from "react";
import { useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/game-sound";
import type { HubGameProps } from "./catalog";
import { usePlayfield } from "./engine/playfield";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import {
  BALL_R,
  BRICK_WORLD,
  type BrickState,
  launch,
  movePaddle,
  newBrickState,
  PADDLE_H,
  PADDLE_W,
  PADDLE_Y,
  tick,
} from "./logic/brick-breaker";
import { useReportScore } from "./use-report-score";

/** How far one press of an arrow key moves the paddle, in game units. */
const KEY_STEP = 5;
/** One colour per row, top to bottom. */
const ROW_COLOURS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6"];

/**
 * The board's own colour, and the bright edge on its walls. The space around the board
 * (the board keeps its shape on any screen) is near-black, so players see where the
 * walls are (user, 2026-12-10).
 */
export const BOARD_COLOUR = "#1e293b";
const WALL_EDGE = "rgba(125, 211, 252, 0.85)";

/** Draws one frame of the board: its background and walls, bricks, paddle and ball. */
export function paintBrickBoard(ctx: CanvasRenderingContext2D, s: BrickState) {
  paintBrickStill(ctx, s);
  paintBrickMoving(ctx, s);
}

/**
 * What changes only when a brick breaks or a new wall starts. The still part is drawn once
 * per key and copied each frame: the wall's Pi drew the whole board every frame and
 * managed 30 fps; copied, with the paddle and ball on top, it holds 60 (2026-12-11).
 */
export function brickStillKey(s: BrickState): string {
  return `${s.level}:${s.bricks.map((b) => b.id).join(",")}`;
}

/** The still part: the board's background and walls, and the bricks. */
export function paintBrickStill(ctx: CanvasRenderingContext2D, s: BrickState) {
  ctx.fillStyle = BOARD_COLOUR;
  ctx.fillRect(0, 0, BRICK_WORLD.w, BRICK_WORLD.h);
  // Left, top and right are walls the ball bounces off; the bottom is open.
  ctx.strokeStyle = WALL_EDGE;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(0, BRICK_WORLD.h);
  ctx.lineTo(0, 0);
  ctx.lineTo(BRICK_WORLD.w, 0);
  ctx.lineTo(BRICK_WORLD.w, BRICK_WORLD.h);
  ctx.stroke();
  for (const b of s.bricks) {
    ctx.fillStyle = ROW_COLOURS[b.row % ROW_COLOURS.length];
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, 0.6);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(b.x + 0.4, b.y + 0.3, b.w - 0.8, 0.6);
  }
}

/** The moving part: the paddle and the ball. */
export function paintBrickMoving(ctx: CanvasRenderingContext2D, s: BrickState) {
  ctx.fillStyle = "#e5e7eb";
  ctx.beginPath();
  ctx.roundRect(s.paddleX - PADDLE_W / 2, PADDLE_Y, PADDLE_W, PADDLE_H, 1);
  ctx.fill();
  ctx.fillStyle = "#38bdf8";
  ctx.fillRect(s.paddleX - 2, PADDLE_Y + 0.4, 4, PADDLE_H - 0.8);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(s.ball.x, s.ball.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * What the page shows outside the canvas. The game re-renders only when this changes;
 * the loop paints the ball and paddle itself.
 */
export function brickViewKey(s: BrickState | null): string {
  if (!s) return "none";
  return [s.score, s.lives, s.level, s.ball.stuck, s.over].join("|");
}

/**
 * Brick Breaker: drag anywhere to move the paddle (or use the arrow keys), tap (or
 * Space) to launch the ball, and clear the wall. Three balls; each new wall is faster.
 */
export function BrickBreakerGame({
  rng = Math.random,
  onScore,
}: HubGameProps & { rng?: () => number }) {
  const [state, change] = useLiveState<BrickState | null>(
    () => null,
    brickViewKey,
  );
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(BRICK_WORLD);
  const paint = useCallback(
    (s: BrickState) =>
      drawLayers(
        brickStillKey(s),
        (ctx) => paintBrickStill(ctx, s),
        (ctx) => paintBrickMoving(ctx, s),
      ),
    [drawLayers],
  );
  const over = state?.over ?? false;
  const running = state !== null && !over;
  useReportScore(onScore, state?.score ?? 0, state === null || over);

  const play = (next: BrickState | null) => {
    if (next) for (const sound of next.events) playSound(sound);
  };

  useGameLoop((dt) => {
    const next = change((s) => (s ? tick(s, dt) : s));
    play(next);
    if (next) paint(next);
  }, running);

  // Draw the board as soon as a game starts, before the first frame, and the last one.
  useEffect(() => {
    if (state) paint(state);
  }, [state, paint]);

  useEffect(() => {
    if (!running) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        const step = event.key === "ArrowLeft" ? -KEY_STEP : KEY_STEP;
        change((s) => (s ? movePaddle(s, s.paddleX + step) : s));
      } else if (event.key === " " || event.key === "ArrowUp") {
        event.preventDefault();
        play(change((s) => (s ? launch(s, rng) : s)));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const follow = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!running) return;
    const { x } = pointFrom(event);
    change((s) => (s ? movePaddle(s, x) : s));
  };

  const tap = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!running) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const { x } = pointFrom(event);
    play(change((s) => (s ? launch(movePaddle(s, x), rng) : s)));
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 justify-between text-xl font-semibold text-foreground lg:text-3xl">
        <span>Score: {state?.score ?? 0}</span>
        <span>Wall {state?.level ?? 1}</span>
        <span>Balls: {state?.lives ?? 3}</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-black">
        <canvas
          ref={canvasRef}
          aria-label="Brick Breaker play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={tap}
          onPointerMove={follow}
        />
        {running && state.ball.stuck && (
          <p className="pointer-events-none absolute inset-x-0 bottom-[22%] text-center text-xl font-semibold text-white/90 lg:text-3xl">
            Tap to launch
          </p>
        )}
        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/40 p-4 text-center">
            <p className="text-xl font-semibold text-white">
              Drag to move the paddle and bounce the ball into the bricks. You
              have three balls.
            </p>
            <Button
              className="min-h-14 w-48 text-lg"
              onClick={() => change(() => newBrickState())}
            >
              Start
            </Button>
          </div>
        )}
        {state?.over && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50"
          >
            <p className="text-3xl font-bold text-white">
              Game over! Score {state.score}
            </p>
            <Button
              className="min-h-11"
              onClick={() => change(() => newBrickState())}
            >
              Again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
