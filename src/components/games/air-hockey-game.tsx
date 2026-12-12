import type { PointerEvent as ReactPointerEvent } from "react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/game-sound";
import type { HubGameProps } from "./catalog";
import { usePlayfield } from "./engine/playfield";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import {
  aim,
  GOAL_HALF,
  HOCKEY_WORLD,
  type HockeyState,
  MALLET_R,
  newHockeyState,
  PUCK_R,
  type Side,
  tick,
  WIN_SCORE,
} from "./logic/air-hockey";

const MID = HOCKEY_WORLD.w / 2;
const CENTRE_Y = HOCKEY_WORLD.h / 2;
/** How fast the keys move a mallet, units per ms. */
const KEY_SPEED = 0.08;
/** WASD moves the left mallet and the arrows the right one (the arrows play the left against the hub). */
const KEYS: Record<
  string,
  { side: "left" | "right" | "you"; dx: number; dy: number }
> = {
  w: { side: "left", dx: 0, dy: -1 },
  a: { side: "left", dx: -1, dy: 0 },
  s: { side: "left", dx: 0, dy: 1 },
  d: { side: "left", dx: 1, dy: 0 },
  ArrowUp: { side: "you", dx: 0, dy: -1 },
  ArrowLeft: { side: "you", dx: -1, dy: 0 },
  ArrowDown: { side: "you", dx: 0, dy: 1 },
  ArrowRight: { side: "you", dx: 1, dy: 0 },
};

function drawMallet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  colour: string,
) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, MALLET_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.arc(x, y, MALLET_R * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, MALLET_R * 0.35, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The rink never changes, so it is drawn once into a cached picture and copied each
 * frame (StillLayer in the playfield); only the puck and mallets are drawn every frame.
 * Drawing everything each frame held Brick Breaker at 30 fps on the wall (2026-12-11).
 */
const RINK_KEY = "rink";

/** The still part: the rink, its lines and the goal mouths. */
export function paintHockeyStill(ctx: CanvasRenderingContext2D) {
  const { w, h } = HOCKEY_WORLD;
  ctx.fillStyle = "#e8f4fb";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#9cc9e3";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.moveTo(MID, 0);
  ctx.lineTo(MID, h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(MID, CENTRE_Y, 12, 0, Math.PI * 2);
  ctx.stroke();
  // Goal mouths: a dark slot at each end, and a crease in each side's colour.
  ctx.fillStyle = "#1f2937";
  ctx.fillRect(0, CENTRE_Y - GOAL_HALF, 1.2, GOAL_HALF * 2);
  ctx.fillRect(w - 1.2, CENTRE_Y - GOAL_HALF, 1.2, GOAL_HALF * 2);
  ctx.strokeStyle = "rgba(220,38,38,0.5)";
  ctx.beginPath();
  ctx.arc(0, CENTRE_Y, GOAL_HALF + 4, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(37,99,235,0.5)";
  ctx.beginPath();
  ctx.arc(w, CENTRE_Y, GOAL_HALF + 4, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.stroke();
}

/** The moving part: the puck and both mallets. */
export function paintHockeyMoving(
  ctx: CanvasRenderingContext2D,
  s: HockeyState,
) {
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(s.puck.x, s.puck.y, PUCK_R, 0, Math.PI * 2);
  ctx.fill();
  drawMallet(ctx, s.left.x, s.left.y, "#dc2626");
  drawMallet(ctx, s.right.x, s.right.y, "#2563eb");
}

/**
 * What the page shows outside the canvas. The game re-renders only when this changes;
 * the loop paints the puck and mallets itself.
 */
export function hockeyViewKey(s: HockeyState | null): string {
  if (!s) return "none";
  return [s.scores.left, s.scores.right, s.winner, s.hub].join("|");
}

/**
 * Air Hockey, first to seven. Two players share the wall: a finger on the left half
 * moves the red mallet and one on the right half the blue one (several fingers at once
 * on the Pi). Or play the hub, which takes the blue side; then any finger, the mouse or
 * the arrow keys move yours. No score for the leaderboard: it's a match, not a record.
 */
export function AirHockeyGame(_props: HubGameProps) {
  const [state, change] = useLiveState<HockeyState | null>(
    () => null,
    hockeyViewKey,
  );
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(HOCKEY_WORLD);
  /** Which side each finger that is down is moving. */
  const fingers = useRef(new Map<number, Side>());
  const held = useRef(new Set<string>());
  const running = state !== null && state.winner === null;
  const hub = state?.hub ?? false;

  useGameLoop((dt) => {
    const next = change((s) => {
      if (!s) return s;
      let moved = s;
      for (const key of held.current) {
        const k = KEYS[key];
        if (!k) continue;
        const side = k.side === "you" ? (s.hub ? "left" : "right") : k.side;
        const m = moved[side];
        moved = aim(moved, side, {
          x: m.tx + k.dx * KEY_SPEED * dt,
          y: m.ty + k.dy * KEY_SPEED * dt,
        });
      }
      return tick(moved, dt);
    });
    if (!next) return;
    for (const sound of next.events) playSound(sound);
    if (next.winner) playSound("bonus");
    drawLayers(RINK_KEY, paintHockeyStill, (ctx) =>
      paintHockeyMoving(ctx, next),
    );
  }, running);

  useEffect(() => {
    if (state)
      drawLayers(RINK_KEY, paintHockeyStill, (ctx) =>
        paintHockeyMoving(ctx, state),
      );
  }, [state, drawLayers]);

  useEffect(() => {
    if (!running) return;
    const down = (event: KeyboardEvent) => {
      if (KEYS[event.key]) {
        event.preventDefault();
        held.current.add(event.key);
      }
    };
    const up = (event: KeyboardEvent) => held.current.delete(event.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      held.current.clear();
    };
  }, [running]);

  const start = (withHub: boolean) => {
    fingers.current.clear();
    change(() => newHockeyState(withHub));
  };

  const press = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!running) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const p = pointFrom(event);
    // Against the hub every finger is yours; otherwise the side you touched.
    const side: Side = hub || p.x < MID ? "left" : "right";
    fingers.current.set(event.pointerId, side);
    change((s) => (s ? aim(s, side, p) : s));
  };

  const drag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const side = fingers.current.get(event.pointerId);
    if (!side || !running) return;
    const p = pointFrom(event);
    change((s) => (s ? aim(s, side, p) : s));
  };

  const lift = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    fingers.current.delete(event.pointerId);
  };

  const names = hub
    ? { left: "You", right: "Hub" }
    : { left: "Left", right: "Right" };
  const winnerText =
    state?.winner &&
    (hub
      ? state.winner === "left"
        ? "You win!"
        : "The hub wins!"
      : `${names[state.winner]} wins!`);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 items-center justify-between text-xl font-semibold text-foreground lg:text-3xl">
        <span className="text-red-600 dark:text-red-400">Red</span>
        <span className="text-2xl tabular-nums lg:text-4xl">
          {state
            ? `${names.left} ${state.scores.left} – ${state.scores.right} ${names.right}`
            : "Air Hockey"}
        </span>
        <span className="text-blue-600 dark:text-blue-400">Blue</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-slate-300 dark:bg-slate-800">
        <canvas
          ref={canvasRef}
          aria-label="Air Hockey table"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={press}
          onPointerMove={drag}
          onPointerUp={lift}
          onPointerCancel={lift}
        />
        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/40 p-4 text-center">
            <p className="text-xl font-semibold text-white">
              First to {WIN_SCORE} goals wins. Move your mallet with your
              finger.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button
                className="min-h-14 w-48 text-lg"
                onClick={() => start(false)}
              >
                Two players
              </Button>
              <Button
                className="min-h-14 w-48 text-lg"
                onClick={() => start(true)}
              >
                Play the hub
              </Button>
            </div>
          </div>
        )}
        {state !== null &&
          state.winner === null &&
          state.scores.left + state.scores.right === 0 && (
            <p className="pointer-events-none absolute inset-x-0 top-3 text-center font-semibold text-slate-600 lg:text-2xl">
              First to {WIN_SCORE}
            </p>
          )}
        {winnerText && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50"
          >
            <p className="text-3xl font-bold text-white">{winnerText}</p>
            <Button className="min-h-11" onClick={() => change(() => null)}>
              Again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
