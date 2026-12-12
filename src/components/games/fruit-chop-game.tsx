import type { PointerEvent as ReactPointerEvent } from "react";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { usePrefersReducedMotion } from "@/hooks";
import { playSound } from "@/lib/game-sound";
import { haptics } from "@/lib/haptics";
import type { HubGameProps } from "./catalog";
import { usePlayfield } from "./engine/playfield";
import { useGameLoop } from "./engine/use-game-loop";
import { useLiveState } from "./engine/use-live-state";
import {
  paintFruitChop,
  paintFruitStill,
  TRAIL_MS,
  type Trail,
} from "./fruit-chop-art";
import {
  endStroke,
  FRUIT_ROUND_MS,
  FRUIT_WORLD,
  type FruitState,
  newFruitState,
  slice,
  tick,
} from "./logic/fruit-chop";
import { useReportScore } from "./use-report-score";

/** How long "Combo ×3!" stays up. */
const COMBO_SHOW_MS = 1200;

/** Whole seconds left in the round, as the page shows them. */
function secondsLeftOf(state: FruitState | null): number {
  return state
    ? Math.max(0, Math.ceil((FRUIT_ROUND_MS - state.elapsedMs) / 1000))
    : FRUIT_ROUND_MS / 1000;
}

/** The combo banner while it is showing, else null. */
function shownCombo(state: FruitState | null) {
  return state?.combo && state.elapsedMs - state.combo.atMs < COMBO_SHOW_MS
    ? state.combo
    : null;
}

/**
 * What the page shows outside the canvas. The game re-renders only when this changes;
 * the loop paints the fruit and blades itself.
 */
export function fruitViewKey(s: FruitState | null): string {
  if (!s) return "none";
  return [
    s.score,
    secondsLeftOf(s),
    shownCombo(s)?.count ?? "",
    s.elapsedMs >= FRUIT_ROUND_MS,
  ].join("|");
}

/**
 * Fruit Chop: a minute of fruit thrown up from below; swipe through it to chop it.
 * Three or more in one swipe is a bonus; a bomb costs 10. Every finger is its own blade
 * (on the wall, several people can chop at once); a mouse drag works too.
 */
export function FruitChopGame({
  rng = Math.random,
  onScore,
}: HubGameProps & { rng?: () => number }) {
  const [state, change] = useLiveState<FruitState | null>(
    () => null,
    fruitViewKey,
  );
  const { canvasRef, drawLayers, pointFrom } = usePlayfield(FRUIT_WORLD);
  const reduceMotion = usePrefersReducedMotion();
  /** Each finger that is down: its trail, newest point last. */
  const blades = useRef(new Map<number, Trail>());
  /** Trails of lifted fingers, left to fade. */
  const fading = useRef<Trail[]>([]);
  const done = state !== null && state.elapsedMs >= FRUIT_ROUND_MS;
  const running = state !== null && !done;
  useReportScore(onScore, state?.score ?? 0, state === null || done);

  const play = (next: FruitState | null) => {
    if (!next || next.events.length === 0) return;
    for (const sound of next.events) playSound(sound);
    haptics.tap();
  };

  useGameLoop((dt) => {
    const next = change((s) => (s ? tick(s, dt, rng) : s));
    if (!next) return;
    const now = performance.now();
    fading.current = fading.current.filter(
      (trail) => now - (trail.at(-1)?.t ?? 0) < TRAIL_MS,
    );
    for (const trail of blades.current.values()) {
      while (trail.length > 1 && now - trail[0].t > TRAIL_MS) trail.shift();
    }
    drawLayers("board", paintFruitStill, (ctx) =>
      paintFruitChop(
        ctx,
        next,
        [...blades.current.values(), ...fading.current],
        now,
        reduceMotion,
      ),
    );
  }, running);

  const down = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!running) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const p = pointFrom(event);
    blades.current.set(event.pointerId, [{ ...p, t: performance.now() }]);
  };

  const move = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const trail = blades.current.get(event.pointerId);
    if (!trail || !running) return;
    const last = trail[trail.length - 1];
    const now = performance.now();
    const p = pointFrom(event);
    trail.push({ ...p, t: now });
    play(
      change((s) => (s ? slice(s, last, p, now - last.t, event.pointerId) : s)),
    );
  };

  const up = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const trail = blades.current.get(event.pointerId);
    if (!trail) return;
    blades.current.delete(event.pointerId);
    fading.current.push(trail);
    play(change((s) => (s ? endStroke(s, event.pointerId) : s)));
  };

  const start = () => {
    blades.current.clear();
    fading.current = [];
    change(() => newFruitState());
  };

  const secondsLeft = secondsLeftOf(state);
  const combo = shownCombo(state);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-3 sm:p-4">
      <div className="flex shrink-0 justify-between text-xl font-semibold text-foreground lg:text-3xl">
        <span>Score: {state?.score ?? 0}</span>
        {combo && (
          <span className="text-amber-600 dark:text-amber-400">
            Combo ×{combo.count}! +{combo.count}
          </span>
        )}
        <span>{secondsLeft}s</span>
      </div>
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-2xl bg-[radial-gradient(circle_at_50%_40%,#7a4a2a,#4a2a16)]">
        <canvas
          ref={canvasRef}
          aria-label="Fruit Chop play area"
          className="absolute inset-0 h-full w-full touch-none select-none"
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        />
        {state === null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/40 p-4 text-center">
            <p className="text-xl font-semibold text-white">
              Swipe through the fruit to chop it! Three in one swipe is a bonus.
              Don't touch the bombs.
            </p>
            <Button className="min-h-14 w-48 text-lg" onClick={start}>
              Start
            </Button>
          </div>
        )}
        {done && (
          <div
            role="status"
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/50"
          >
            <p className="text-3xl font-bold text-white">
              Time's up! Score {state.score}
            </p>
            <Button className="min-h-11" onClick={start}>
              Again
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
